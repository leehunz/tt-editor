import { EmbedBlot, type ScrollBlot } from 'parchment';
import Delta from 'quill-delta';
import Engine from '../engine/core.js';
import type { Range } from '../engine/core/selection.js';
import { isAssetId } from '../model/schema.js';
import type { InsertOp } from '../model/types.js';
import type { ImageUrl } from '../render/render.js';
import type { PendingUpload, UploadImage } from './image-types.js';
import { applyStep } from './step.js';

/** 엔진 안에서 쓰는 이미지 값. 올리는 중인 이미지는 문서에 없는 값으로 구별한다. */
type ImageValue = string | { upload: number };

interface Upload {
  file: File;
  /** 다 올릴 때까지 보여 줄 미리보기. */
  preview: string;
  /** `detached`는 본문에서 지워진 상태다. 실행 취소로 돌아오면 다시 올린다. */
  status: PendingUpload['status'] | 'detached' | 'done';
  error?: string;
  assetId?: string;
  controller?: AbortController;
}

const owners = new WeakMap<object, Images>();

export const imagesOf = (engine: Engine) => owners.get(engine.scroll);

export class ImageBlot extends EmbedBlot {
  static override blotName = 'image';
  static override tagName = 'IMG';

  declare domNode: HTMLImageElement;

  static override create(value: ImageValue) {
    const node = super.create() as HTMLImageElement;
    if (typeof value === 'string') node.dataset.assetId = value;
    else node.dataset.upload = String(value.upload);
    return node;
  }

  static override value(node: HTMLElement): ImageValue {
    const { assetId, upload } = node.dataset;
    return assetId ?? { upload: Number(upload) };
  }

  static override formats(node: HTMLElement) {
    const alt = node.getAttribute('alt');
    const width = Number(node.getAttribute('width'));
    return { ...(alt && { alt }), ...(width > 0 && { width }) };
  }

  constructor(scroll: ScrollBlot, node: Node) {
    super(scroll, node);
    owners.get(scroll)?.show(this.domNode);
  }

  override format(name: string, value: unknown) {
    if (name !== 'alt' && name !== 'width') super.format(name, value);
    else if (value) this.domNode.setAttribute(name, String(value));
    else this.domNode.removeAttribute(name);
  }
}

export interface ImagesOptions {
  upload?: UploadImage;
  imageUrl?: ImageUrl;
  /** 올리는 중인 이미지의 목록이나 상태가 바뀌었다. */
  onStatus(): void;
  /** 업로드가 끝나 문서에 이미지가 생겼다. `index`는 문서 기준 위치다. */
  onUploaded(index: number, op: InsertOp): void;
}

/**
 * 본문 이미지의 주소와 업로드를 맡는다.
 *
 * 올리는 중인 이미지는 엔진 안에서 임시 번호를 가진 값으로 남고, 자산이 되어도 그
 * 값을 바꾸지 않는다. 바꾸면 실행 취소 기록이 임시 상태를 되살린다. 문서로 내보낼 때
 * 번호를 자산 ID로 옮기고, 아직 자산이 없으면 뺀다.
 */
export class Images {
  private uploads = new Map<number, Upload>();
  private lastId = 0;

  constructor(
    private engine: Engine,
    private options: ImagesOptions,
  ) {
    owners.set(engine.scroll, this);
    // 이미지를 눌러도 선택하지 않는 브라우저가 있다.
    engine.root.addEventListener('click', ({ target }) => {
      if (!(target instanceof HTMLImageElement) || !engine.isEnabled()) return;
      const index = this.indexOf(target);
      if (index !== null) engine.setSelection(index, 1, 'user');
    });
  }

  get canUpload() {
    return !!this.options.upload;
  }

  urlOf(assetId: string) {
    return this.options.imageUrl?.(assetId) ?? null;
  }

  /** 새로 만들어졌거나 상태가 바뀐 요소에 주소를 넣는다. */
  show(node: HTMLImageElement) {
    const upload = this.uploads.get(Number(node.dataset.upload));
    const assetId = node.dataset.assetId ?? upload?.assetId;
    const url = assetId ? this.urlOf(assetId) : upload?.preview;
    if (url) node.src = url;
    else node.removeAttribute('src');
    if (upload && upload.status !== 'done') node.dataset.status = upload.status;
    else delete node.dataset.status;
  }

  /** `range`를 이미지로 바꾸고 올리기 시작한다. */
  insert(range: Range, files: File[]) {
    const { engine } = this;
    const delta = new Delta().retain(range.index);
    for (const file of files) {
      this.lastId += 1;
      this.uploads.set(this.lastId, {
        file,
        preview: URL.createObjectURL(file),
        status: 'detached',
      });
      delta.insert({ image: { upload: this.lastId } });
    }
    // 본문에 나타나면 sync()가 올리기 시작한다.
    applyStep(engine, delta, {
      select: [range.index + files.length],
      replace: range,
    });
  }

  pending(): PendingUpload[] {
    return [...this.uploads].flatMap(([id, { file, status, error }]) =>
      status === 'uploading' || status === 'failed'
        ? [{ id, name: file.name, status, ...(error && { error }) }]
        : [],
    );
  }

  /** 본문에서 사라진 업로드는 중단하고, 실행 취소로 돌아온 것은 다시 시작한다. */
  sync() {
    for (const [id, upload] of this.uploads) {
      if (upload.status === 'done') continue;
      const isPresent = this.nodeOf(id) !== null;
      if (isPresent && upload.status === 'detached') {
        this.start(id, upload);
      } else if (!isPresent && upload.status !== 'detached') {
        upload.controller?.abort();
        upload.status = 'detached';
        this.options.onStatus();
      }
    }
  }

  retry(id: number) {
    const upload = this.uploads.get(id);
    if (upload?.status === 'failed') this.start(id, upload);
  }

  remove(id: number) {
    const node = this.nodeOf(id);
    const index = node && this.indexOf(node);
    if (index !== null) this.engine.deleteText(index, 1, 'user');
  }

  /** 엔진의 내용을 문서로 내보낼 형태로 바꾼다. */
  resolve(ops: readonly { insert?: unknown }[]) {
    return ops.flatMap((op) => {
      const image = (op.insert as { image?: ImageValue } | undefined)?.image;
      if (typeof image !== 'object') return [op];
      const assetId = this.uploads.get(image.upload)?.assetId;
      return assetId ? [{ ...op, insert: { image: assetId } }] : [];
    }) as InsertOp[];
  }

  /**
   * 엔진의 변경을 문서 기준으로 바꾼다. 문서에 없는 이미지가 끼어 있으면 위치가
   * 어긋나므로 앞뒤 문서를 비교한다.
   */
  resolveChange(change: Delta, previous: Delta) {
    // 입력할 때마다 부르므로 올리는 중인 것이 없으면 문서 전체를 읽지 않는다.
    // 지워진 업로드는 실행 취소로 돌아왔을 때만 다시 센다.
    const mayDiffer = [...this.uploads].some(
      ([id, { assetId, status }]) =>
        !assetId && (status !== 'detached' || this.nodeOf(id) !== null),
    );
    const current = mayDiffer ? this.engine.getContents() : change;
    const hasUnresolved =
      mayDiffer &&
      [previous, current].some(
        ({ ops }) => this.resolve(ops).length < ops.length,
      );
    return hasUnresolved
      ? new Delta(this.resolve(previous.ops)).diff(
          new Delta(this.resolve(current.ops)),
        )
      : new Delta(this.resolve(change.ops));
  }

  /** 문서에는 없는, 올리는 중인 이미지의 엔진 위치. */
  hiddenIndexes() {
    return [...this.uploads]
      .filter(([, { assetId }]) => !assetId)
      .map(([id]) => this.nodeOf(id))
      .map((node) => node && this.indexOf(node))
      .filter((index) => index !== null)
      .sort((a, b) => a - b);
  }

  /** 엔진의 위치를 문서의 위치로 바꾼다. */
  toDocumentIndex(index: number) {
    return index - this.hiddenIndexes().filter((at) => at < index).length;
  }

  /** 문서의 위치를 엔진의 위치로 바꾼다. 숨은 이미지가 있으면 그 앞이다. */
  toEngineIndex(index: number) {
    return this.hiddenIndexes().reduce(
      (result, at) => (at < result ? result + 1 : result),
      index,
    );
  }

  /** 되돌릴 수 없게 된 업로드를 버린다. */
  reset() {
    for (const upload of this.uploads.values()) {
      upload.controller?.abort();
      URL.revokeObjectURL(upload.preview);
    }
    this.uploads.clear();
  }

  private nodeOf(id: number) {
    return this.engine.root.querySelector<HTMLImageElement>(
      `img[data-upload="${id}"]`,
    );
  }

  private indexOf(node: HTMLImageElement) {
    const blot = this.engine.scroll.find(node);
    return blot ? blot.offset(this.engine.scroll) : null;
  }

  private setStatus(id: number, upload: Upload, status: Upload['status']) {
    upload.status = status;
    const node = this.nodeOf(id);
    if (node) this.show(node);
    this.options.onStatus();
  }

  private start(id: number, upload: Upload) {
    const controller = new AbortController();
    upload.controller = controller;
    upload.error = undefined;
    this.setStatus(id, upload, 'uploading');
    // 호스트의 함수가 동기적으로 던진 오류도 실패로 다룬다.
    void Promise.resolve()
      .then(() => this.options.upload!(upload.file, controller.signal))
      .then((result) => {
        if (controller.signal.aborted) return;
        if (!isAssetId(result?.assetId)) {
          throw new Error('upload did not return a valid assetId.');
        }
        upload.assetId = result.assetId;
        this.setStatus(id, upload, 'done');
        URL.revokeObjectURL(upload.preview);
        this.reportUploaded(id);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        upload.error = error instanceof Error ? error.message : String(error);
        this.setStatus(id, upload, 'failed');
      });
  }

  private reportUploaded(id: number) {
    const node = this.nodeOf(id);
    const index = node && this.indexOf(node);
    if (index === null) return;
    const before = this.resolve(this.engine.getContents(0, index).ops);
    const [op] = this.resolve(this.engine.getContents(index, 1).ops);
    this.options.onUploaded(new Delta(before).length(), op);
  }
}
