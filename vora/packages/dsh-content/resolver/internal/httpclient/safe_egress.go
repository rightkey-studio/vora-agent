package httpclient

import (
	"context"
	"errors"
	"fmt"
	"net"
	"net/http"
	"net/netip"
	"net/url"
	"strconv"
	"strings"
	"time"
)

const (
	defaultEgressTimeout      = 30 * time.Second
	defaultEgressDialTimeout  = 15 * time.Second
	defaultEgressMaxRedirects = 5
)

var nonPublicEgressPrefixes = []netip.Prefix{
	netip.MustParsePrefix("0.0.0.0/8"),
	netip.MustParsePrefix("10.0.0.0/8"),
	netip.MustParsePrefix("100.64.0.0/10"),
	netip.MustParsePrefix("127.0.0.0/8"),
	netip.MustParsePrefix("169.254.0.0/16"),
	netip.MustParsePrefix("172.16.0.0/12"),
	netip.MustParsePrefix("192.0.0.0/24"),
	netip.MustParsePrefix("192.0.2.0/24"),
	netip.MustParsePrefix("192.168.0.0/16"),
	netip.MustParsePrefix("198.18.0.0/15"),
	netip.MustParsePrefix("198.51.100.0/24"),
	netip.MustParsePrefix("203.0.113.0/24"),
	netip.MustParsePrefix("224.0.0.0/4"),
	netip.MustParsePrefix("240.0.0.0/4"),
	netip.MustParsePrefix("100::/64"),
	netip.MustParsePrefix("2001:2::/48"),
	netip.MustParsePrefix("2001:db8::/32"),
	netip.MustParsePrefix("fc00::/7"),
	netip.MustParsePrefix("fe80::/10"),
	netip.MustParsePrefix("ff00::/8"),
}

var (
	fakeIPEgressPrefix     = netip.MustParsePrefix("198.18.0.0/15")
	ipv4TranslatedIPPrefix = netip.MustParsePrefix("::ffff:0:0:0/96")
)

// ErrEgressRejected identifies a request rejected by the outbound network
// policy. Callers may use errors.Is through url.Error/net.OpError wrapping and
// must avoid treating this class as a retryable transport failure.
var ErrEgressRejected = errors.New("safe egress rejected")

func egressRejected(message string) error {
	return fmt.Errorf("%w: %s", ErrEgressRejected, message)
}

// EgressPolicy controls which network classes a safe outbound request may use.
// Production callers should keep both fields false. The opt-ins exist for
// explicit local test and fake-IP DNS environments.
type EgressPolicy struct {
	AllowPrivateNetworks bool
	AllowFakeIP          bool
}

// SafeEgressOptions configures a provider-agnostic outbound HTTP client.
type SafeEgressOptions struct {
	Timeout               time.Duration
	DialTimeout           time.Duration
	ResponseHeaderTimeout time.Duration
	MaxRedirects          int
	Policy                EgressPolicy
	PrepareRedirect       func(*http.Request)
}

type safeEgressTransport struct {
	base   http.RoundTripper
	policy EgressPolicy
}

func newSafeEgressTransport(base http.RoundTripper, policy EgressPolicy) http.RoundTripper {
	if base == nil {
		base = http.DefaultTransport
	}
	return &safeEgressTransport{base: base, policy: policy}
}

func (t *safeEgressTransport) RoundTrip(req *http.Request) (*http.Response, error) {
	resp, err := t.base.RoundTrip(req)
	if err != nil || resp == nil || !followedRedirectStatus(resp.StatusCode) {
		return resp, err
	}
	location := resp.Header.Get("Location")
	if location == "" {
		return resp, nil
	}
	target, parseErr := req.URL.Parse(location)
	if parseErr == nil {
		parseErr = ValidateEgressURL(target.String(), t.policy)
	}
	if parseErr == nil {
		return resp, nil
	}
	if resp.Body != nil {
		_ = resp.Body.Close()
	}
	return nil, egressRejected("redirect target is not allowed")
}

func followedRedirectStatus(status int) bool {
	switch status {
	case http.StatusMovedPermanently, http.StatusFound, http.StatusSeeOther, http.StatusTemporaryRedirect, http.StatusPermanentRedirect:
		return true
	default:
		return false
	}
}

// ValidateEgressURL validates URL-level outbound safety. Hostname resolution is
// revalidated by the safe dialer when a request is sent.
func ValidateEgressURL(rawURL string, policy EgressPolicy) error {
	parsed, err := url.Parse(strings.TrimSpace(rawURL))
	if err != nil {
		return egressRejected("url is invalid")
	}
	if parsed.Scheme != "http" && parsed.Scheme != "https" {
		return egressRejected("scheme is not allowed")
	}
	if parsed.User != nil {
		return egressRejected("userinfo is not allowed")
	}
	if !egressPortAllowed(parsed.Scheme, parsed.Port()) {
		return egressRejected("port is not allowed")
	}
	host := strings.TrimSuffix(strings.ToLower(strings.TrimSpace(parsed.Hostname())), ".")
	if host == "" || host == "localhost" {
		return egressRejected("host is not allowed")
	}
	if ip := net.ParseIP(host); ip != nil {
		if classifyEgressIP(ip) == egressIPClassFake || !egressIPAllowed(ip, policy) {
			return egressRejected("host is not public")
		}
	}
	return nil
}

// SelectEgressDialAddress rejects unsafe or mixed DNS answers and returns one
// pinned address for the actual connection.
func SelectEgressDialAddress(host, port string, ips []net.IP, policy EgressPolicy) (string, error) {
	if !egressPortAllowed("", port) {
		return "", egressRejected("port is not allowed")
	}
	var selected net.IP
	selectedClass := egressIPClassInvalid
	for _, ip := range ips {
		class := classifyEgressIP(ip)
		if !egressIPClassAllowed(class, policy) {
			return "", egressRejected("resolved address is not allowed")
		}
		if selected == nil {
			selected = ip
			selectedClass = class
			continue
		}
		if selectedClass != class && !policy.AllowPrivateNetworks {
			return "", egressRejected("mixed network classes are not allowed")
		}
	}
	if selected == nil {
		return "", egressRejected("host resolved no allowed addresses")
	}
	return net.JoinHostPort(selected.String(), port), nil
}

// NewSafeEgressClient returns an HTTP client with environment proxies disabled,
// DNS answers pinned after validation, and every redirect revalidated.
func NewSafeEgressClient(options SafeEgressOptions) *http.Client {
	timeout := options.Timeout
	if timeout <= 0 {
		timeout = defaultEgressTimeout
	}
	dialTimeout := options.DialTimeout
	if dialTimeout <= 0 {
		dialTimeout = defaultEgressDialTimeout
	}
	maxRedirects := options.MaxRedirects
	if maxRedirects <= 0 {
		maxRedirects = defaultEgressMaxRedirects
	}

	transport := http.DefaultTransport.(*http.Transport).Clone()
	transport.Proxy = nil
	if options.ResponseHeaderTimeout > 0 {
		transport.ResponseHeaderTimeout = options.ResponseHeaderTimeout
	}
	dialer := &net.Dialer{Timeout: dialTimeout, KeepAlive: 30 * time.Second}
	transport.DialContext = func(ctx context.Context, network, address string) (net.Conn, error) {
		host, port, err := net.SplitHostPort(address)
		if err != nil {
			return nil, err
		}
		ips, err := net.DefaultResolver.LookupIP(ctx, "ip", host)
		if err != nil {
			return nil, err
		}
		dialAddress, err := SelectEgressDialAddress(host, port, ips, options.Policy)
		if err != nil {
			return nil, err
		}
		return dialer.DialContext(ctx, network, dialAddress)
	}

	return &http.Client{
		Timeout:   timeout,
		Transport: newSafeEgressTransport(transport, options.Policy),
		CheckRedirect: func(req *http.Request, via []*http.Request) error {
			if len(via) >= maxRedirects {
				return egressRejected("redirect limit exceeded")
			}
			if err := ValidateEgressURL(req.URL.String(), options.Policy); err != nil {
				return err
			}
			if options.PrepareRedirect != nil {
				options.PrepareRedirect(req)
			}
			return nil
		},
	}
}

type egressIPClass uint8

const (
	egressIPClassInvalid egressIPClass = iota
	egressIPClassPublic
	egressIPClassPrivate
	egressIPClassFake
)

func classifyEgressIP(ip net.IP) egressIPClass {
	addr, ok := netip.AddrFromSlice(ip)
	if !ok {
		return egressIPClassInvalid
	}
	addr = normalizeEgressAddr(addr)
	if fakeIPEgressPrefix.Contains(addr) {
		return egressIPClassFake
	}
	if isPublicEgressAddr(addr) {
		return egressIPClassPublic
	}
	return egressIPClassPrivate
}

// normalizeEgressAddr unwraps IPv4 addresses embedded by fake-IP DNS
// resolvers. netip.Addr.Unmap handles ::ffff:<IPv4>, while some dual-stack
// resolvers return the distinct ::ffff:0:<IPv4> form.
func normalizeEgressAddr(addr netip.Addr) netip.Addr {
	addr = addr.Unmap()
	if !ipv4TranslatedIPPrefix.Contains(addr) {
		return addr
	}
	value := addr.As16()
	return netip.AddrFrom4([4]byte{value[12], value[13], value[14], value[15]})
}

func egressIPAllowed(ip net.IP, policy EgressPolicy) bool {
	return egressIPClassAllowed(classifyEgressIP(ip), policy)
}

func egressIPClassAllowed(class egressIPClass, policy EgressPolicy) bool {
	switch class {
	case egressIPClassPublic:
		return true
	case egressIPClassFake:
		return policy.AllowFakeIP || policy.AllowPrivateNetworks
	case egressIPClassPrivate:
		return policy.AllowPrivateNetworks
	default:
		return false
	}
}

func isPublicEgressAddr(addr netip.Addr) bool {
	if !addr.IsValid() || !addr.IsGlobalUnicast() || addr.IsPrivate() || addr.IsLoopback() || addr.IsLinkLocalUnicast() || addr.IsUnspecified() || addr.IsMulticast() {
		return false
	}
	for _, prefix := range nonPublicEgressPrefixes {
		if prefix.Contains(addr) {
			return false
		}
	}
	return true
}

func egressPortAllowed(scheme, port string) bool {
	if port == "" {
		return true
	}
	value, err := strconv.Atoi(port)
	if err != nil {
		return false
	}
	switch scheme {
	case "http":
		return value == 80
	case "https":
		return value == 443
	default:
		return value == 80 || value == 443
	}
}
