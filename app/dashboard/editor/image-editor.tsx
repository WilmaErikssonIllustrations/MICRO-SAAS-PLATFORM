"use client";

import { createUsePuck, useGetPuck } from "@puckeditor/core";
import { type CSSProperties, type ReactNode, useEffect, useState } from "react";
import { ImageEditorContext, type ImageEditorTarget } from "@/components/page-blocks/image-editor-context";
import { updateBlockProps } from "@/components/page-blocks/update-block";
import type { PageConfig } from "@/lib/page/config";
import { fontCss, GOOGLE_FONTS } from "@/lib/page/fonts";
import {
  changeForDevice,
  deviceSettings,
  hasDeviceSettings,
  IMAGE_ASPECTS,
  IMAGE_FILTERS,
  IMAGE_RADII,
  IMAGE_RANGES,
  type ImageDevice,
  type ImageEdit,
  imageEditStyle,
  imageFrameStyle,
  type ImageSettings,
  resetDevice,
  withImageDefaults,
} from "@/lib/page/image-edit";

const usePuck = createUsePuck<PageConfig>();

// Puck `puck` override: wraps the whole editor, inside Puck's context.
// Module-level on purpose: Puck remounts the editor when it changes identity.
export function EditorShell({ children }: { children: ReactNode }) {
  const [target, setTarget] = useState<ImageEditorTarget | null>(null);
  return (
    <ImageEditorContext.Provider value={{ open: setTarget }}>
      <FontPreviews />
      {children}
      {target && <ImageEditorDialog target={target} onClose={() => setTarget(null)} />}
    </ImageEditorContext.Provider>
  );
}

/** Loads every font in the editor itself, so font menus can preview them. */
function FontPreviews() {
  const customFonts = usePuck((s) => s.appState.data.root.props?.customFonts);
  return (
    <style>{fontCss(GOOGLE_FONTS.map((font) => font.name), Array.isArray(customFonts) ? customFonts : [])}</style>
  );
}

const TABS = { adjust: "Justera", filter: "Filter", crop: "Beskär", shape: "Form" } as const;
type Tab = keyof typeof TABS;

/** The tabs as icons: sliders, a magic wand, a crop frame and a rounded corner. */
const TAB_ICONS: Record<Tab, ReactNode> = {
  adjust: (
    <>
      <path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1" />
      <circle cx="15" cy="6" r="2" />
      <circle cx="9" cy="12" r="2" />
      <circle cx="17" cy="18" r="2" />
    </>
  ),
  filter: <path d="m14 4 1 2 2 1-2 1-1 2-1-2-2-1 2-1zM5 21 16 10M18 15l.7 1.3L20 17l-1.3.7L18 19l-.7-1.3L16 17l1.3-.7z" />,
  crop: <path d="M6 2v14a2 2 0 0 0 2 2h14M18 22V8a2 2 0 0 0-2-2H2" />,
  shape: <path d="M4 20V12a8 8 0 0 1 8-8h8" />,
};

const SLIDERS = [
  { key: "brightness", label: "Ljusstyrka" },
  { key: "contrast", label: "Kontrast" },
  { key: "saturation", label: "Mättnad" },
  { key: "blur", label: "Oskärpa" },
] as const;

function ImageEditorDialog({ target, onClose }: { target: ImageEditorTarget; onClose: () => void }) {
  const getPuck = useGetPuck();
  const item = usePuck((s) => s.getItemById(target.blockId));
  const [tab, setTab] = useState<Tab>("adjust");
  // The preview as on a computer, a tablet or a phone (the switch above it).
  // Every control shows and changes that device's settings.
  const [device, setDevice] = useState<Device>("all");
  const src = item?.props[target.imageProp as keyof typeof item.props];
  const stored = withImageDefaults(item?.props[target.editProp as keyof typeof item.props] as Partial<ImageEdit>);
  const edit = deviceSettings(stored, device);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  if (!item || typeof src !== "string" || !src) return null;

  // Every change goes straight to the page, so the canvas and undo follow.
  // On a tablet or phone it's that device's own change.
  const save = (next: ImageEdit) => updateBlockProps(getPuck(), target.blockId, { [target.editProp]: next });
  const change = (patch: Partial<ImageSettings>) => save(changeForDevice(stored, device, patch));

  const tabs = (Object.keys(TABS) as Tab[]).filter((key) => !(target.background && key === "shape"));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Redigera bild"
      className="fixed inset-0 z-1000 flex items-center justify-center bg-zinc-950/60 p-4 backdrop-blur-sm"
      onPointerDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <div className="flex max-h-full w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-(--editor-surface) shadow-2xl md:flex-row">
        <div className="flex min-h-64 flex-1 items-center justify-center bg-[repeating-conic-gradient(#f4f4f5_0_25%,#fff_0_50%)] bg-size-[20px_20px] p-6">
          <div className="flex w-full flex-col items-center gap-3">
            <div role="tablist" aria-label="Förhandsvisning" className="flex gap-1 rounded-lg bg-(--editor-surface)/90 p-1 text-sm shadow-sm">
              {(Object.keys(DEVICES) as Device[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={device === key}
                  aria-label={DEVICES[key]}
                  title={key === "all" ? "Alla enheter" : DEVICES[key]}
                  onClick={() => setDevice(key)}
                  className={`flex size-8 items-center justify-center rounded-md ${
                    device === key ? "bg-violet-600 text-white" : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
                  }`}
                >
                  <DeviceIcon device={key} />
                </button>
              ))}
            </div>
            <Preview
              src={src}
              edit={edit}
              background={target.background}
              device={device === "tablet" || device === "phone" ? deviceFrame(device, item, target.background) : null}
              ownSettings={hasDeviceSettings(stored, device)}
              // A click picks the position for the device shown.
              onFocus={(x, y) => change({ focusX: x, focusY: y })}
              showFocus={tab === "crop"}
            />
          </div>
        </div>

        <div className="flex w-full flex-col border-t border-zinc-200 md:w-80 md:border-t-0 md:border-l">
          <div className="flex items-center justify-between px-5 pt-4">
            <h2 className="text-base font-semibold">Redigera bild</h2>
            <button type="button" onClick={onClose} aria-label="Stäng" className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </div>

          <div role="tablist" className="mx-5 mt-3 flex gap-1 rounded-lg bg-zinc-100 p-1 text-sm">
            {tabs.map((key) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                aria-label={TABS[key]}
                title={TABS[key]}
                onClick={() => setTab(key)}
                className={`flex flex-1 items-center justify-center rounded-md py-1.5 ${tab === key ? "bg-(--editor-surface) text-violet-700 shadow-sm" : "text-zinc-600 hover:text-zinc-900"}`}
              >
                <LineIcon>{TAB_ICONS[key]}</LineIcon>
              </button>
            ))}
          </div>

          <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5 text-sm">
            {/* The tabs are icons, so say which one is open. */}
            <p className="-mb-2 text-xs font-semibold tracking-wide text-zinc-400 uppercase">{TABS[tab]}</p>
            {device !== "all" && (
              <DeviceNotice
                name={DEVICES[device].toLowerCase()}
                own={hasDeviceSettings(stored, device)}
                onFollow={() => save(resetDevice(stored, device))}
              />
            )}
            {tab === "adjust" &&
              SLIDERS.map(({ key, label }) => (
                <Slider
                  key={key}
                  label={label}
                  value={edit[key]}
                  {...IMAGE_RANGES[key]}
                  unit={key === "blur" ? " px" : " %"}
                  onChange={(value) => change({ [key]: value })}
                />
              ))}

            {tab === "filter" && (
              <div className="grid grid-cols-3 gap-2">
                {(Object.keys(IMAGE_FILTERS) as ImageSettings["filter"][]).map((filter) => (
                  <button
                    key={filter}
                    type="button"
                    onClick={() => change({ filter })}
                    className={`overflow-hidden rounded-lg text-xs ring-2 ${edit.filter === filter ? "ring-violet-600" : "ring-transparent hover:ring-zinc-300"}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- user uploads on S3 */}
                    <img src={src} alt="" className="aspect-square w-full object-cover" style={{ filter: IMAGE_FILTERS[filter].css || undefined }} />
                    <span className="block py-1">{IMAGE_FILTERS[filter].label}</span>
                  </button>
                ))}
              </div>
            )}

            {tab === "crop" && (
              <>
                {!target.background && (
                  <ShapeChoice
                    label="Format"
                    value={edit.aspect}
                    options={IMAGE_ASPECTS}
                    shape={(key) => ASPECT_SHAPES[key]}
                    onChange={(aspect) => change({ aspect })}
                  />
                )}
                <Slider label="Zoom" value={edit.zoom} {...IMAGE_RANGES.zoom} unit=" %" onChange={(zoom) => change({ zoom })} />
                <p className="text-xs text-zinc-500">Klicka i bilden för att välja vad som ska synas i mitten.</p>
                <Slider label="Fokus vågrätt" value={edit.focusX} {...IMAGE_RANGES.focusX} unit=" %" onChange={(focusX) => change({ focusX })} />
                <Slider label="Fokus lodrätt" value={edit.focusY} {...IMAGE_RANGES.focusY} unit=" %" onChange={(focusY) => change({ focusY })} />
                <div>
                  <p className="mb-2 font-medium">Spegla</p>
                  <div className="flex gap-2">
                    <IconToggle label="Spegla vågrätt" active={edit.flipX} onClick={() => change({ flipX: !edit.flipX })}>
                      <path d="M12 3v18M8 7l-5 5 5 5zM16 7l5 5-5 5z" />
                    </IconToggle>
                    <IconToggle label="Spegla lodrätt" active={edit.flipY} onClick={() => change({ flipY: !edit.flipY })}>
                      <path d="M3 12h18M7 8l5-5 5 5zM7 16l5 5 5-5z" />
                    </IconToggle>
                  </div>
                </div>
              </>
            )}

            {tab === "shape" && (
              <ShapeChoice
                label="Hörn"
                value={edit.radius}
                options={IMAGE_RADII}
                shape={(key) => ({ width: 28, height: 28, borderRadius: RADIUS_PX[key] })}
                onChange={(radius) => change({ radius })}
              />
            )}
          </div>

          <div className="flex gap-2 border-t border-zinc-200 px-5 py-4">
            <button
              type="button"
              // The device shown: the settings for all, or a device's own
              // (it then follows all again).
              onClick={() => save(resetDevice(stored, device))}
              className="flex-1 rounded-lg border border-zinc-200 px-3 py-2 text-sm font-semibold hover:bg-zinc-50"
            >
              Återställ
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-lg bg-violet-600 px-3 py-2 text-sm font-semibold text-white hover:bg-violet-700"
            >
              Klar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

const DEVICES = {
  all: "Alla",
  desktop: "Dator",
  tablet: "Surfplatta",
  phone: "Mobil",
} as const satisfies Record<ImageDevice, string>;
type Device = ImageDevice;

/** The device switch's icons; "Alla" is a computer with a phone in front (responsive). */
function DeviceIcon({ device }: { device: Device }) {
  const paths = {
    all: (
      <>
        <path d="M13 16H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v3" />
        <path d="M7 20h6M10 16v4" />
        <rect x="15" y="10" width="7" height="11" rx="1.5" />
        <path d="M18.5 18h0" />
      </>
    ),
    desktop: (
      <>
        <rect x="3" y="4" width="18" height="12" rx="1.5" />
        <path d="M8 20h8M12 16v4" />
      </>
    ),
    tablet: (
      <>
        <rect x="5" y="3" width="14" height="18" rx="2" />
        <path d="M12 18h0" />
      </>
    ),
    phone: (
      <>
        <rect x="7" y="3" width="10" height="18" rx="2" />
        <path d="M11 18h2" />
      </>
    ),
  } satisfies Record<Device, ReactNode>;
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {paths[device]}
    </svg>
  );
}

/** Whether a device follows Alla or has its own settings, and a way back. */
function DeviceNotice({ name, own, onFollow }: { name: string; own: boolean; onFollow: () => void }) {
  return own ? (
    <div className="flex items-center justify-between gap-2 rounded-lg bg-violet-50 px-3 py-2 text-xs text-violet-900">
      <span>Egna inställningar för {name}. Ändringar här gäller bara {name}.</span>
      <button type="button" onClick={onFollow} className="shrink-0 font-semibold underline hover:no-underline">
        Följ Alla
      </button>
    </div>
  ) : (
    <p className="rounded-lg bg-zinc-50 px-3 py-2 text-xs text-zinc-600">
      Följer Alla. Det du ändrar här gäller bara {name}.
    </p>
  );
}

/**
 * How the image is framed on a tablet or phone. Phones (below 640 px): a
 * tall crop where it fills an area (the Hero with "Samma som på datorn",
 * background boxes), else uncropped (the Hero shows the whole image on
 * phones otherwise; Bild keeps its format). Tablets get the computer
 * layout: the Hero fills a wide area unless it shows the whole image.
 */
type DeviceFrame = { kind: "tablet" | "phone"; aspectRatio?: string };

function deviceFrame(
  kind: DeviceFrame["kind"],
  item: { type: string; props: Record<string, unknown> },
  background: boolean,
): DeviceFrame {
  if (kind === "phone") {
    if (item.type === "Hero") {
      return (item.props.mobileFit ?? "whole") === "same" ? { kind, aspectRatio: "9 / 16" } : { kind };
    }
    return background ? { kind, aspectRatio: "4 / 5" } : { kind };
  }
  if (item.type === "Hero") {
    // As in Hero (blocks.tsx): the whole image only without a set height.
    const whole = item.props.imageFit === "whole" && !item.props.heroHeight;
    return whole ? { kind } : { kind, aspectRatio: "5 / 4" };
  }
  return background ? { kind, aspectRatio: "4 / 3" } : { kind };
}

const deviceClasses = {
  tablet: "max-w-md rounded-[1.25rem] ring-[10px] ring-zinc-900",
  phone: "max-w-60 rounded-[1.75rem] ring-8 ring-zinc-900",
} as const;

/** The image as it will look on the page (or a device); click it to set the focus point. */
function Preview({
  src,
  edit,
  background,
  device,
  ownSettings,
  showFocus,
  onFocus,
}: {
  src: string;
  /** The settings of the device shown. */
  edit: ImageSettings;
  background: boolean;
  /** Show it as on a tablet or phone. */
  device: DeviceFrame | null;
  /** The tablet or phone shown has settings of its own (a violet focus point). */
  ownSettings: boolean;
  showFocus: boolean;
  onFocus: (x: number, y: number) => void;
}) {
  const frame = device
    ? { ...(background ? {} : imageFrameStyle(edit)), ...(device.aspectRatio && { aspectRatio: device.aspectRatio }) }
    : background
      ? { aspectRatio: "16 / 9" }
      : imageFrameStyle(edit);
  const cropped = device
    ? Boolean(device.aspectRatio) || (!background && edit.aspect !== "original")
    : background || edit.aspect !== "original";
  return (
    <div
      style={frame}
      className={`relative w-full cursor-crosshair overflow-hidden shadow-lg ${
        device ? deviceClasses[device.kind] : "max-w-xl"
      } ${cropped ? "" : "max-h-[60vh]"}`}
      onClick={(event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        onFocus(
          Math.round(((event.clientX - rect.left) / rect.width) * 100),
          Math.round(((event.clientY - rect.top) / rect.height) * 100),
        );
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- user uploads on S3 */}
      <img src={src} alt="" style={imageEditStyle(edit)} className={`block w-full object-cover ${cropped ? "h-full" : "h-auto"}`} />
      {showFocus && (
        <span
          aria-hidden
          className={`pointer-events-none absolute size-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,.4)] ${
            ownSettings ? "bg-violet-600" : ""
          }`}
          style={{ left: `${edit.focusX}%`, top: `${edit.focusY}%` }}
        />
      )}
    </div>
  );
}

function Slider({
  label,
  value,
  min,
  max,
  unit,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  unit: string;
  onChange: (value: number) => void;
}) {
  return (
    <label className="block">
      <span className="flex justify-between font-medium">
        {label}
        <span className="font-normal text-zinc-500 tabular-nums">
          {value}
          {unit}
        </span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="mt-2 w-full accent-violet-600"
      />
    </label>
  );
}

/** The formats as rectangles of their shape ("Original": a dashed frame). */
const ASPECT_SHAPES: Record<keyof typeof IMAGE_ASPECTS, CSSProperties> = {
  original: { width: 30, height: 22, borderStyle: "dashed" },
  "1:1": { width: 24, height: 24 },
  "4:3": { width: 30, height: 22.5 },
  "16:9": { width: 32, height: 18 },
  "3:4": { width: 21, height: 28 },
};

/** Corner sizes, scaled down to the 28 px sample. */
const RADIUS_PX: Record<keyof typeof IMAGE_RADII, number> = { none: 0, sm: 5, lg: 10, full: 9999 };

/** A choice shown as shapes (formats, corners); the name is the tooltip and shows beside the label. */
function ShapeChoice<K extends string>({
  label,
  value,
  options,
  shape,
  onChange,
}: {
  label: string;
  value: K;
  options: Record<K, { label: string }>;
  shape: (key: K) => CSSProperties;
  onChange: (value: K) => void;
}) {
  return (
    <div>
      <p className="mb-2 font-medium">
        {label}
        <span className="ml-1.5 font-normal text-zinc-500">{options[value]?.label}</span>
      </p>
      <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
        {(Object.keys(options) as K[]).map((key) => (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={value === key}
            aria-label={options[key].label}
            title={options[key].label}
            onClick={() => onChange(key)}
            className={`flex size-12 items-center justify-center rounded-lg border ${
              value === key ? "border-violet-600 bg-violet-50 text-violet-700" : "border-zinc-200 text-zinc-500 hover:bg-zinc-50"
            }`}
          >
            <span aria-hidden className="block border-2 border-current" style={shape(key)} />
          </button>
        ))}
      </div>
    </div>
  );
}

/** An on/off button with an icon; the name is the tooltip. */
function IconToggle({
  label,
  active,
  onClick,
  children,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={label}
      title={label}
      onClick={onClick}
      className={`flex size-12 items-center justify-center rounded-lg border ${
        active ? "border-violet-600 bg-violet-50 text-violet-700" : "border-zinc-200 text-zinc-600 hover:bg-zinc-50"
      }`}
    >
      <LineIcon>{children}</LineIcon>
    </button>
  );
}

function LineIcon({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {children}
    </svg>
  );
}
