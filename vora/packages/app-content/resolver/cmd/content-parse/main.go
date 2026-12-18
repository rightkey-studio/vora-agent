// Command content-parse is 内容运营's local parsing service. The plugin Host starts it as a child process, reads the
// ready line from its stdout and talks to it over loopback HTTP with a per-run token; closing stdin stops it, so it
// never outlives the Host. Parsed records and their media stay in the data directory on this machine.
package main

import (
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"os"
	"time"
)

const tokenEnv = "CONTENT_PARSE_TOKEN"

func main() {
	dataDir := flag.String("data-dir", "", "解析记录与媒体的保存目录")
	listen := flag.String("listen", "127.0.0.1:0", "本机监听地址")
	flag.Parse()
	token := os.Getenv(tokenEnv)
	if *dataDir == "" || len(token) < 32 {
		log.Fatal("需要 -data-dir 和至少 32 个字符的 " + tokenEnv)
	}
	svc, err := openService(*dataDir, newResolvers())
	if err != nil {
		if errors.Is(err, errStoreInUse) {
			announce(map[string]any{"type": "busy"})
			os.Exit(2)
		}
		log.Fatal(err)
	}
	ln, err := net.Listen("tcp4", *listen)
	if err != nil {
		svc.close()
		log.Fatal(err)
	}
	server := &http.Server{Handler: guard(token, svc.handler()), ReadHeaderTimeout: 10 * time.Second, IdleTimeout: 60 * time.Second}
	go func() {
		if err := server.Serve(ln); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Fatal(err)
		}
	}()
	announce(map[string]any{"type": "ready", "url": "http://" + ln.Addr().String(), "browser": svc.browserAvailable})
	// The Host holds our stdin open for as long as it wants the service; EOF means it is gone.
	_, _ = io.Copy(io.Discard, os.Stdin)
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	_ = server.Shutdown(ctx)
	svc.close()
}

func announce(message map[string]any) {
	line, _ := json.Marshal(message)
	fmt.Println(string(line))
}
