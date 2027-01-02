// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Reed-Solomon decoding with errors and erasures over any small field. Every symbology here
// uses generator roots a^1 ... a^nc.

#pragma once

#include "Core.hpp"

namespace jackalope {

/// GF(2^m) with the given primitive polynomial and generator 2.
template <int kSize, int kPolynomial>
struct BinaryField {
  static constexpr int kOrder = kSize - 1;
  uint8_t exp[2 * kOrder];
  uint8_t log[kSize];
  constexpr BinaryField() : exp{}, log{} {
    int v = 1;
    for (int i = 0; i < kOrder; ++i) {
      exp[i] = exp[i + kOrder] = static_cast<uint8_t>(v);
      log[v] = static_cast<uint8_t>(i);
      v <<= 1;
      if (v >= kSize) v ^= kPolynomial;
    }
  }
  static constexpr int Add(int a, int b) { return a ^ b; }
  static constexpr int Sub(int a, int b) { return a ^ b; }
  constexpr int Mul(int a, int b) const { return a && b ? exp[log[a] + log[b]] : 0; }
  constexpr int Div(int a, int b) const { return a ? exp[log[a] + kOrder - log[b]] : 0; }
  constexpr int Exp(int i) const { return exp[i % kOrder]; }
};

/// GF(p) for a prime p and a primitive root.
template <int kPrime, int kRoot>
struct PrimeField {
  static constexpr int kOrder = kPrime - 1;
  uint8_t exp[2 * kOrder];
  uint8_t log[kPrime];
  constexpr PrimeField() : exp{}, log{} {
    int v = 1;
    for (int i = 0; i < kOrder; ++i) {
      exp[i] = exp[i + kOrder] = static_cast<uint8_t>(v);
      log[v] = static_cast<uint8_t>(i);
      v = v * kRoot % kPrime;
    }
  }
  static constexpr int Add(int a, int b) { return a + b >= kPrime ? a + b - kPrime : a + b; }
  static constexpr int Sub(int a, int b) { return a >= b ? a - b : a - b + kPrime; }
  constexpr int Mul(int a, int b) const { return a && b ? exp[log[a] + log[b]] : 0; }
  constexpr int Div(int a, int b) const { return a ? exp[log[a] + kOrder - log[b]] : 0; }
  constexpr int Exp(int i) const { return exp[i % kOrder]; }
};

/// Corrects `codeword` (n symbols, highest power first, the last nc of them checks) in place.
/// `erasures` lists known-bad positions. Returns the number of symbols that were wrong or
/// erased, or -1 when there are too many.
template <typename Field>
int CorrectErrors(const Field& f, uint8_t* codeword, int n, int nc, const uint8_t* erasures, int numErasures) {
  constexpr int kMax = 128;
  if (nc >= kMax || n > Field::kOrder || numErasures > nc) return -1;

  int syndromes[kMax];
  auto computeSyndromes = [&] {
    bool clean = true;
    for (int j = 0; j < nc; ++j) {
      const int root = f.Exp(j + 1);
      int s = 0;
      for (int i = 0; i < n; ++i) s = f.Add(f.Mul(s, root), codeword[i]);
      syndromes[j] = s;
      clean = clean && s == 0;
    }
    return clean;
  };
  if (computeSyndromes()) return numErasures;

  // Erasure locator, then Berlekamp-Massey seeded with it (Blahut).
  int locator[kMax + 1] = {1};
  for (int k = 0; k < numErasures; ++k) {
    const int x = f.Exp(n - 1 - erasures[k]);
    for (int i = k + 1; i > 0; --i) locator[i] = f.Sub(locator[i], f.Mul(x, locator[i - 1]));
  }
  int support[kMax + 1];
  for (int i = 0; i <= nc; ++i) support[i] = locator[i];
  int length = numErasures;
  for (int r = numErasures + 1; r <= nc; ++r) {
    int delta = 0;
    for (int j = 0; j < r; ++j) delta = f.Add(delta, f.Mul(locator[j], syndromes[r - 1 - j]));
    for (int i = nc; i > 0; --i) support[i] = support[i - 1];
    support[0] = 0;
    if (delta == 0) continue;
    int next[kMax + 1];
    for (int i = 0; i <= nc; ++i) next[i] = f.Sub(locator[i], f.Mul(delta, support[i]));
    if (2 * length <= r - 1 + numErasures) {
      for (int i = 0; i <= nc; ++i) support[i] = f.Div(locator[i], delta);
      length = r - length + numErasures;
    }
    for (int i = 0; i <= nc; ++i) locator[i] = next[i];
  }
  int degree = nc;
  while (degree > 0 && locator[degree] == 0) --degree;
  if (degree == 0 || degree != length || 2 * (degree - numErasures) + numErasures > nc) return -1;

  int evaluator[kMax];
  for (int i = 0; i < nc; ++i) {
    int v = 0;
    for (int j = 0; j <= i; ++j) v = f.Add(v, f.Mul(locator[j], syndromes[i - j]));
    evaluator[i] = v;
  }
  int found = 0;
  for (int position = 0; position < n; ++position) {
    const int inverse = f.Exp(Field::kOrder - (n - 1 - position) % Field::kOrder);
    int value = 0;
    for (int i = degree; i >= 0; --i) value = f.Add(f.Mul(value, inverse), locator[i]);
    if (value != 0) continue;
    int omega = 0;
    for (int i = nc - 1; i >= 0; --i) omega = f.Add(f.Mul(omega, inverse), evaluator[i]);
    int derivative = 0;
    int power = 1;
    for (int i = 1; i <= degree; ++i) {
      int term = f.Mul(locator[i], power);
      int multiple = 0;
      for (int k = 0; k < i; ++k) multiple = f.Add(multiple, term);
      derivative = f.Add(derivative, multiple);
      power = f.Mul(power, inverse);
    }
    if (derivative == 0) return -1;
    // error = -omega / derivative, and the codeword is received - error.
    const int magnitude = f.Div(omega, derivative);
    codeword[position] = static_cast<uint8_t>(f.Add(codeword[position], magnitude));
    ++found;
  }
  if (found != degree || !computeSyndromes()) return -1;
  return found;
}

} // namespace jackalope
