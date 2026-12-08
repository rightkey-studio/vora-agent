#pragma once
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif
typedef struct DSHEchoCanceller DSHEchoCanceller;
DSHEchoCanceller *dsh_echo_create(void);
void dsh_echo_destroy(DSHEchoCanceller *state);
void dsh_echo_render(DSHEchoCanceller *state, const float *samples, size_t count);
void dsh_echo_capture(DSHEchoCanceller *state, float *samples);
void dsh_echo_metrics(DSHEchoCanceller *state, double *erle, int *delay_ms);
#ifdef __cplusplus
}
#endif
