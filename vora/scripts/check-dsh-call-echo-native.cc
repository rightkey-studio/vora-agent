#include "../packages/dsh-call/native/echo-cancellation.h"
#include <algorithm>
#include <cassert>
#include <cmath>
#include <iostream>
#include <limits>
#include <random>
#include <vector>

// Offline acoustic simulation: independent near-end speech-like signal, delayed
// multi-path loudspeaker echo, irregular render chunks, clear/tail and restart.
int main() {
  constexpr int rate = 16000, length = 24 * rate;
  std::mt19937 random(731);
  std::normal_distribution<float> noise(0, .12f);
  std::vector<float> far(length), near(length), input(length), result(length);
  for (int i = 1; i < length; ++i) {
    far[i] = .75f * far[i-1] + .25f * noise(random);
    if (i >= 10*rate && i < 17*rate) near[i] = .08f * std::sin(i * .071 + .3 * std::sin(i * .003)) + .03f * std::sin(i * .177);
    if (i >= 20*rate) far[i] = 0;
  }
  for (const int delay : {80, 450, 800}) {
    auto *echo = dsh_echo_create(); assert(echo);
    const int samples = delay * rate / 1000;
    for (int i = 0; i < length; ++i) input[i] = near[i] + (i >= samples ? far[i-samples] * .6f : 0) + (i >= samples+157 ? far[i-samples-157] * .2f : 0);
    for (int i = 0; i < length; i += 1600) {
      dsh_echo_render(echo, far.data()+i, 791);
      dsh_echo_render(echo, far.data()+i+791, 809);
      for (int k = i; k < i+1600; k += 160) {
        std::copy_n(input.data()+k, 160, result.data()+k);
        dsh_echo_capture(echo, result.data()+k);
      }
    }
    double before=0,after=0;
    for(int i=6*rate;i<10*rate;++i) { before+=input[i]*input[i];after+=result[i]*result[i]; }
    const double reduction=10*std::log10(before/std::max(after,1e-15));
    double best=0, gain=0;
    for(int lag=0;lag<400;++lag) {
      double xy=0,xx=0,yy=0;
      for(int i=12*rate;i<16*rate;++i) { xy+=near[i]*result[i+lag];xx+=near[i]*near[i];yy+=result[i+lag]*result[i+lag]; }
      const double corr=xy/std::sqrt(xx*yy);
      if(corr>best) { best=corr;gain=xy/xx; }
    }
    std::cout << "delay_ms=" << delay << " echo_reduction_db=" << reduction << " double_talk_correlation=" << best << " near_gain=" << gain << std::endl;
    assert(reduction>20); assert(best>.8); assert(gain>.6);
    for(float value:result) assert(std::isfinite(value) && std::abs(value)<=1);
    dsh_echo_destroy(echo);
  }
  auto *echo=dsh_echo_create();assert(echo);
  for(int i=0;i<length;i+=160) { std::copy_n(near.data()+i,160,result.data()+i); dsh_echo_capture(echo,result.data()+i); }
  double nearEnergy=0,outputEnergy=0;
  for(int i=12*rate;i<16*rate;++i) { nearEnergy+=near[i]*near[i];outputEnergy+=result[i]*result[i]; }
  assert(outputEnergy/nearEnergy>.8);
  float invalid[160];std::fill_n(invalid,160,std::numeric_limits<float>::quiet_NaN());dsh_echo_capture(echo,invalid);for(float value:invalid)assert(std::isfinite(value));
  dsh_echo_destroy(echo);
  std::cout << "AEC native checks passed: independent speech survives playback, long echo paths, unaligned blocks, silence and reset" << std::endl;
}
