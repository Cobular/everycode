# Jackalope

Reads the barcodes other scanners say don't exist. zxing-cpp reads most of what Everycode scans;
Jackalope is our own library for the codes zxing-cpp can't read, and runs next to it.

| Reader name | Code                  | Registry ids             |
| ----------- | --------------------- | ------------------------ |
| `DotCode`   | DotCode               | `dotcode`, `gs1-dotcode` |
| `HanXin`    | Han Xin Code          | `hanxin`                 |
| `USPSIMb`   | USPS Intelligent Mail | `usps-imb`               |
| `RM4SCC`    | Royal Mail 4-State    | `royalmail`              |
| `KIX`       | Dutch KIX             | `kix`                    |
| `AusPost`   | Australia Post        | `auspost`                |
| `JapanPost` | Japan Post            | `japanpost`              |

It takes the same image as zxing, runs after it, and gives results with the same fields.

## Layout

- `src/`: the library. Freestanding C++20: no standard library, no exceptions, and one arena for
  all memory. `Jackalope.hpp` is all a caller needs.
- `wasm/`: the same code for the web. `jackalope.wasm` is committed.
- `bench/`: how well and how fast it reads.
- `scripts/`: builds the `.wasm` and generates `src/Tables.hpp`.

The app reaches it through the zxing module, which merges both engines' results:

- **iOS and Android** compile `src/` (`Jackalope.podspec`, `CMakeLists.txt`).
  `modules/zxing/cpp/JackalopeBridge.cpp` turns its results into zxing's own `Content`, so text,
  ECIs and GS1 follow zxing's rules.
- **Web** loads the `.wasm`. `modules/zxing/src/web/jackalope.ts` and `content.ts` follow the same
  rules in TypeScript. Browsers without WebAssembly SIMD (Safari before 16.4) go without
  Jackalope; zxing's formats still work.

## After changing the C++

```sh
bun run build:jackalope   # rebuilds the .wasm; a test fails if it does not match src/
bun run bench:jackalope   # about a minute
```

Building the `.wasm` needs a clang that targets `wasm32` and a `wasm-ld`. Apple's clang does not:
`brew install llvm lld`, or point `CLANG` and `WASM_LD` at others.

The bench draws codes with bwip-js and then shrinks, tilts, bends, blurs, covers and adds noise to
them. It reports:

- how many it reads, compared with `bench/baseline.json`;
- wrong reads, and reads in pictures that hold none of its codes. New ones fail the run;
- the time per camera frame, next to zxing.

`bun run bench:jackalope reads postal/kix` shows one code in full, `--sanitize` checks every memory
access, and `--update` saves a new baseline. Commit that with the change that caused it.

## How it works

1. `Image.cpp` thresholds the image against its local brightness and collects the connected
   dark (and light) areas as blobs: centre, axes, area.
2. `Postal.cpp` chains evenly spaced bars into rows, fits lines through their ends to tell the
   four bar kinds apart, and decodes the row from both sides.
3. `HanXin.cpp` looks for the four corner patterns, fits a perspective grid and refines it
   on the alignment patterns.
4. `DotCode.cpp` grows a grid from neighbouring dots. For dots too small or soft to be blobs,
   it looks for local minima instead.
5. If nothing was found, the image is halved and searched again.

A result must pass the symbology's own check: Reed-Solomon for DotCode, Han Xin and Australia
Post; the CRC for Intelligent Mail; the check character for Royal Mail and Japan Post.

## Limits

- **KIX has no check character.** A KIX whose end is covered can read short. To keep that
  rare, KIX needs blank space at both ends.
- Postal codes are not read mirrored or light on dark.
- Han Xin's Unicode and URI modes are refused, not guessed at.
- The bench has no photos of printed codes yet.
