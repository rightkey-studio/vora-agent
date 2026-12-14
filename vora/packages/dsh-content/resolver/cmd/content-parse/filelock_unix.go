//go:build !windows

package main

import (
	"errors"
	"os"
	"syscall"
)

var errLockBusy = errors.New("file is locked by another process")

// lockFile 以非阻塞方式加排他锁；已被别的进程锁住时返回 errLockBusy。
func lockFile(f *os.File) error {
	if err := syscall.Flock(int(f.Fd()), syscall.LOCK_EX|syscall.LOCK_NB); err != nil {
		if errors.Is(err, syscall.EWOULDBLOCK) || errors.Is(err, syscall.EAGAIN) {
			return errLockBusy
		}
		return err
	}
	return nil
}

func unlockFile(f *os.File) error { return syscall.Flock(int(f.Fd()), syscall.LOCK_UN) }
