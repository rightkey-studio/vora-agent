#include "echo-cancellation.h"
#include <algorithm>
#include <cmath>
#include <memory>
#include <mutex>
#include "api/echo_canceller3_config.h"
#include "api/echo_canceller3_factory.h"
#include "api/environment.h"
#include "audio_processing/audio_buffer.h"

namespace {
constexpr int sample_rate = 16000;
constexpr int frame_samples = 160;
webrtc::EchoCanceller3Config configuration() {
  webrtc::EchoCanceller3Config config;
  // A USB microphone and Bluetooth speaker can exceed the default delay search.
  config.delay.num_filters = 10;
  return config;
}
float pcm(float sample) {
  return std::isfinite(sample) ? std::clamp(sample, -1.f, 1.f) * 32768.f : 0;
}
}

struct DSHEchoCanceller {
  std::mutex render_mutex;
  std::mutex capture_mutex;
  size_t render_count = 0;
  webrtc::Environment environment;
  std::unique_ptr<webrtc::EchoControl> processor =
      webrtc::EchoCanceller3Factory(configuration()).Create(environment, sample_rate, 1, 1);
  webrtc::AudioBuffer render{sample_rate, 1, sample_rate, 1, sample_rate, 1};
  webrtc::AudioBuffer capture{sample_rate, 1, sample_rate, 1, sample_rate, 1};
};

DSHEchoCanceller *dsh_echo_create() {
  try { return new DSHEchoCanceller; } catch (...) { return nullptr; }
}
void dsh_echo_destroy(DSHEchoCanceller *state) { delete state; }

void dsh_echo_render(DSHEchoCanceller *state, const float *samples, size_t count) {
  if (!state || !samples || count > sample_rate) return;
  std::lock_guard lock(state->render_mutex);
  // Feed every rendered sample. Capture/render callbacks can arrive in either
  // order; AEC3's transfer queue and delay estimator align these independent streams.
  for (size_t i = 0; i < count; ++i) {
    state->render.channels()[0][state->render_count++] = pcm(samples[i]);
    if (state->render_count == frame_samples) {
      state->processor->AnalyzeRender(&state->render);
      state->render_count = 0;
    }
  }
}

void dsh_echo_capture(DSHEchoCanceller *state, float *samples) {
  if (!state || !samples) return;
  std::lock_guard lock(state->capture_mutex);
  for (int i = 0; i < frame_samples; ++i) state->capture.channels()[0][i] = pcm(samples[i]);
  state->processor->AnalyzeCapture(&state->capture);
  state->processor->ProcessCapture(&state->capture, false);
  for (int i = 0; i < frame_samples; ++i) {
    const float sample = state->capture.channels_const()[0][i] / 32768.f;
    samples[i] = std::isfinite(sample) ? std::clamp(sample, -1.f, 1.f) : 0;
  }
}

void dsh_echo_metrics(DSHEchoCanceller *state, double *erle, int *delay_ms) {
  if (!state || !erle || !delay_ms) return;
  std::lock_guard lock(state->capture_mutex);
  const auto metrics = state->processor->GetMetrics();
  *erle = std::isfinite(metrics.echo_return_loss_enhancement) ? metrics.echo_return_loss_enhancement : 0;
  *delay_ms = metrics.delay_ms;
}
