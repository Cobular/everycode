/**
 * Drawing and exporting codes for screens.
 *
 *   <CodeImage format="qr" text={payload} options={renderOptions} width={240} />
 *   <StoredCodeImage code={code} width={44} padding={4} />        Library thumbnail
 *   <StoredCodeImage code={code} width={screenWidth - 32} />       Show code (1D fills width)
 *
 * Both always sit on the white `codeTile`, in every theme. Give a width (the tile takes the
 * symbol's aspect ratio), a height, both (the symbol is contained and centred), or neither
 * (intrinsic size). `onRender` reports the RenderResult: `sizeLabel` for the Editor's pills,
 * or `message` when the payload cannot be drawn (the tile then shows `fallback`).
 *
 *   exportCode(source, 'png' | 'svg' | 'pdf')   file in the cache (native) or a download (web)
 *   shareCode(source, kind)                     share sheet / Web Share, else download
 *   printCode(source)                           system print dialog
 *
 * `source` is `exportSourceFromCode(code)` for a stored code, or the Editor's
 * `{ ...renderInput(state), name }`.
 */
export { CodeImage, StoredCodeImage } from './CodeImage';
export type { CodeImageProps, StoredCodeImageProps } from './useCodeRender';
export { renderCached, renderForDisplay } from './cache';
export { codeBox, type CodeBox } from './layout';
export { exportBytes, exportCode, printCode, shareCode } from './export';
export {
  exportFilename,
  exportSourceFromCode,
  printHtml,
  type ExportedFile,
  type ExportKind,
  type ExportSource,
} from './export-shared';
