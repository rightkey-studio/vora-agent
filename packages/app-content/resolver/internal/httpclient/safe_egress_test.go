package httpclient

import (
	"errors"
	"io"
	"net"
	"net/http"
	"net/url"
	"strings"
	"testing"
)

func TestSafeEgressTransportRejectsMalformedRedirectBeforeHTTPClientParsing(t *testing.T) {
	closed := false
	read := false
	transport := newSafeEgressTransport(egressTestRoundTripper(func(req *http.Request) (*http.Response, error) {
		return &http.Response{
			StatusCode: http.StatusFound,
			Header:     http.Header{"Location": {"http://[::1"}},
			Body:       &egressCloseSpy{read: &read, closed: &closed},
			Request:    req,
		}, nil
	}), EgressPolicy{})
	client := &http.Client{Transport: transport}
	req, err := http.NewRequest(http.MethodGet, "https://8.8.8.8/start", nil)
	if err != nil {
		t.Fatalf("new request: %v", err)
	}
	_, err = client.Do(req)
	if !errors.Is(err, ErrEgressRejected) {
		t.Fatalf("Client.Do() error = %v, want ErrEgressRejected", err)
	}
	if !closed {
		t.Fatal("rejected redirect response body was not closed")
	}
	if read {
		t.Fatal("rejected redirect response body was read before close")
	}
	if strings.Contains(err.Error(), "[::1") || strings.Contains(err.Error(), "private redirect body") {
		t.Fatalf("rejection leaked redirect data: %v", err)
	}
}

func TestSafeEgressTransportAllowsRelativeRedirectAndMissingLocationTerminal(t *testing.T) {
	attempt := 0
	transport := newSafeEgressTransport(egressTestRoundTripper(func(req *http.Request) (*http.Response, error) {
		attempt++
		if attempt == 1 {
			return &http.Response{
				StatusCode: http.StatusFound,
				Header:     http.Header{"Location": {"/next"}},
				Body:       io.NopCloser(strings.NewReader("")),
				Request:    req,
			}, nil
		}
		return &http.Response{StatusCode: http.StatusFound, Header: make(http.Header), Body: io.NopCloser(strings.NewReader("")), Request: req}, nil
	}), EgressPolicy{})
	client := &http.Client{Transport: transport}
	resp, err := client.Get("https://8.8.8.8/start")
	if err != nil {
		t.Fatalf("Client.Get() error = %v", err)
	}
	defer resp.Body.Close()
	if attempt != 2 || resp.StatusCode != http.StatusFound {
		t.Fatalf("relative/missing redirect = attempts:%d status:%d", attempt, resp.StatusCode)
	}
}

type egressTestRoundTripper func(*http.Request) (*http.Response, error)

func (fn egressTestRoundTripper) RoundTrip(req *http.Request) (*http.Response, error) {
	return fn(req)
}

type egressCloseSpy struct {
	read   *bool
	closed *bool
}

func (s *egressCloseSpy) Read([]byte) (int, error) {
	*s.read = true
	return 0, io.EOF
}

func (s *egressCloseSpy) Close() error {
	*s.closed = true
	return nil
}

func TestEgressPolicyRejectionsAreTyped(t *testing.T) {
	for _, rawURL := range []string{
		":://invalid",
		"file:///tmp/media",
		"https://user:pass@8.8.8.8/media",
		"https://8.8.8.8:444/media",
		"http://127.0.0.1/media",
	} {
		err := ValidateEgressURL(rawURL, EgressPolicy{})
		if !errors.Is(err, ErrEgressRejected) {
			t.Fatalf("ValidateEgressURL(%q) error = %v, want ErrEgressRejected", rawURL, err)
		}
	}

	for _, ips := range [][]net.IP{
		{net.ParseIP("10.0.0.1")},
		{net.ParseIP("8.8.8.8"), net.ParseIP("10.0.0.1")},
		{net.ParseIP("198.18.0.206")},
		nil,
	} {
		_, err := SelectEgressDialAddress("media.example", "443", ips, EgressPolicy{})
		if !errors.Is(err, ErrEgressRejected) {
			t.Fatalf("SelectEgressDialAddress(%v) error = %v, want ErrEgressRejected", ips, err)
		}
	}
}

func TestEgressRedirectRejectionsRemainTypedThroughURLError(t *testing.T) {
	client := NewSafeEgressClient(SafeEgressOptions{MaxRedirects: 1})
	request, err := http.NewRequest(http.MethodGet, "http://127.0.0.1/private", nil)
	if err != nil {
		t.Fatalf("new request: %v", err)
	}
	redirectErr := client.CheckRedirect(request, nil)
	wrapped := &url.Error{Op: "Get", URL: request.URL.String(), Err: redirectErr}
	if !errors.Is(wrapped, ErrEgressRejected) {
		t.Fatalf("wrapped redirect error = %v, want ErrEgressRejected", wrapped)
	}
	networkWrapped := &net.OpError{Op: "dial", Net: "tcp", Err: wrapped}
	if !errors.Is(networkWrapped, ErrEgressRejected) {
		t.Fatalf("network-wrapped redirect error = %v, want ErrEgressRejected", networkWrapped)
	}

	request, err = http.NewRequest(http.MethodGet, "https://8.8.8.8/media", nil)
	if err != nil {
		t.Fatalf("new request: %v", err)
	}
	limitErr := client.CheckRedirect(request, []*http.Request{request})
	if !errors.Is(limitErr, ErrEgressRejected) {
		t.Fatalf("redirect limit error = %v, want ErrEgressRejected", limitErr)
	}
}

func TestTransportErrorsAreNotTypedAsPolicyRejections(t *testing.T) {
	for _, err := range []error{
		&net.DNSError{Err: "temporary", Name: "media.example", IsTemporary: true},
		&net.OpError{Op: "dial", Net: "tcp", Err: errors.New("connection reset")},
	} {
		if errors.Is(err, ErrEgressRejected) {
			t.Fatalf("transport error %T matched ErrEgressRejected", err)
		}
	}
}

func TestValidateEgressURLAllowsOnlyConfiguredNetworkClasses(t *testing.T) {
	tests := []struct {
		name    string
		rawURL  string
		policy  EgressPolicy
		wantErr bool
	}{
		{name: "public https", rawURL: "https://8.8.8.8/media"},
		{name: "public http", rawURL: "http://1.1.1.1/media"},
		{name: "hostname is checked during dial", rawURL: "https://media.example/asset"},
		{name: "loopback", rawURL: "http://127.0.0.1/media", wantErr: true},
		{name: "private", rawURL: "https://10.0.0.1/media", wantErr: true},
		{name: "carrier grade nat", rawURL: "http://100.64.0.1/media", wantErr: true},
		{name: "documentation range", rawURL: "https://203.0.113.10/media", wantErr: true},
		{name: "fake ip disabled", rawURL: "https://198.18.0.206/media", wantErr: true},
		{name: "literal fake ip remains rejected when dns fake ip is enabled", rawURL: "https://198.18.0.206/media", policy: EgressPolicy{AllowFakeIP: true}, wantErr: true},
		{name: "ipv4-translated fake ip remains rejected as literal", rawURL: "https://[::ffff:0:c612:ce]/media", policy: EgressPolicy{AllowFakeIP: true}, wantErr: true},
		{name: "ipv4-translated private", rawURL: "http://[::ffff:0:a00:1]/media", wantErr: true},
		{name: "private explicitly enabled", rawURL: "http://127.0.0.1/media", policy: EgressPolicy{AllowPrivateNetworks: true}},
		{name: "userinfo", rawURL: "https://user:pass@8.8.8.8/media", wantErr: true},
		{name: "file scheme", rawURL: "file:///tmp/media", wantErr: true},
		{name: "protocol relative", rawURL: "//8.8.8.8/media", wantErr: true},
		{name: "non standard port", rawURL: "https://8.8.8.8:444/media", wantErr: true},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			err := ValidateEgressURL(tt.rawURL, tt.policy)
			if tt.wantErr && err == nil {
				t.Fatalf("ValidateEgressURL(%q) error = nil, want error", tt.rawURL)
			}
			if !tt.wantErr && err != nil {
				t.Fatalf("ValidateEgressURL(%q) error = %v, want nil", tt.rawURL, err)
			}
		})
	}
}

func TestSelectEgressDialAddressRejectsUnsafeOrMixedResolution(t *testing.T) {
	tests := []struct {
		name    string
		ips     []net.IP
		policy  EgressPolicy
		want    string
		wantErr bool
	}{
		{name: "public", ips: []net.IP{net.ParseIP("8.8.8.8"), net.ParseIP("1.1.1.1")}, want: "8.8.8.8:443"},
		{name: "private", ips: []net.IP{net.ParseIP("10.0.0.1")}, wantErr: true},
		{name: "mixed public and private", ips: []net.IP{net.ParseIP("8.8.8.8"), net.ParseIP("10.0.0.1")}, wantErr: true},
		{name: "fake disabled", ips: []net.IP{net.ParseIP("198.18.0.206")}, wantErr: true},
		{name: "fake enabled", ips: []net.IP{net.ParseIP("198.18.0.206"), net.ParseIP("::ffff:198.18.0.206")}, policy: EgressPolicy{AllowFakeIP: true}, want: "198.18.0.206:443"},
		{name: "fake enabled with ipv4-translated answer", ips: []net.IP{net.ParseIP("198.18.0.206"), net.ParseIP("::ffff:0:c612:ce")}, policy: EgressPolicy{AllowFakeIP: true}, want: "198.18.0.206:443"},
		{name: "ipv4-translated private remains rejected", ips: []net.IP{net.ParseIP("::ffff:0:a00:1")}, policy: EgressPolicy{AllowFakeIP: true}, wantErr: true},
		{name: "mixed public and fake", ips: []net.IP{net.ParseIP("8.8.8.8"), net.ParseIP("198.18.0.206")}, policy: EgressPolicy{AllowFakeIP: true}, wantErr: true},
		{name: "empty", wantErr: true},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, err := SelectEgressDialAddress("media.example", "443", tt.ips, tt.policy)
			if tt.wantErr && err == nil {
				t.Fatal("SelectEgressDialAddress() error = nil, want error")
			}
			if !tt.wantErr && err != nil {
				t.Fatalf("SelectEgressDialAddress() error = %v, want nil", err)
			}
			if got != tt.want {
				t.Fatalf("SelectEgressDialAddress() = %q, want %q", got, tt.want)
			}
		})
	}
}

func TestNewSafeEgressClientRevalidatesRedirects(t *testing.T) {
	var prepared int
	client := NewSafeEgressClient(SafeEgressOptions{
		MaxRedirects: 2,
		PrepareRedirect: func(req *http.Request) {
			prepared++
			req.Header.Set("User-Agent", "resolver-issued-agent")
		},
	})
	if client.CheckRedirect == nil {
		t.Fatal("CheckRedirect = nil")
	}

	tests := []struct {
		name    string
		target  string
		via     int
		wantErr bool
	}{
		{name: "unlisted public host", target: "https://8.8.8.8/media"},
		{name: "private host", target: "http://127.0.0.1/media", wantErr: true},
		{name: "unsafe port", target: "https://8.8.8.8:444/media", wantErr: true},
		{name: "redirect limit", target: "https://8.8.8.8/media", via: 2, wantErr: true},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			prepared = 0
			req, err := http.NewRequest(http.MethodGet, tt.target, nil)
			if err != nil {
				t.Fatalf("new request: %v", err)
			}
			err = client.CheckRedirect(req, make([]*http.Request, tt.via))
			if tt.wantErr && err == nil {
				t.Fatal("CheckRedirect() error = nil, want error")
			}
			if !tt.wantErr && err != nil {
				t.Fatalf("CheckRedirect() error = %v, want nil", err)
			}
			if !tt.wantErr {
				if prepared != 1 {
					t.Fatalf("PrepareRedirect calls = %d, want 1", prepared)
				}
				if got := req.Header.Get("User-Agent"); got != "resolver-issued-agent" {
					t.Fatalf("User-Agent = %q", got)
				}
			}
		})
	}
}

func TestNewSafeEgressClientDisablesEnvironmentProxy(t *testing.T) {
	client := NewSafeEgressClient(SafeEgressOptions{})
	wrapped, ok := client.Transport.(*safeEgressTransport)
	if !ok {
		t.Fatalf("Transport = %T, want *safeEgressTransport", client.Transport)
	}
	transport, ok := wrapped.base.(*http.Transport)
	if !ok {
		t.Fatalf("wrapped base = %T, want *http.Transport", wrapped.base)
	}
	if transport.Proxy != nil {
		t.Fatal("Transport.Proxy must be nil")
	}
}
