import { useCallback, useEffect, useRef, useState, type ChangeEvent, type CSSProperties, type FormEvent } from "react";
import "./styles.css";

type Theme = {
  name: string;
  background: string;
  accent: string;
  paper: string;
};
type ThemePattern =
  | "hearts"
  | "sparkles"
  | "flowers"
  | "gingham"
  | "dots"
  | "waves"
  | "stripes"
  | "checker"
  | "confetti"
  | "moons"
  | "bows"
  | "sunbursts";
const stripPatternIds: ThemePattern[] = [
  "hearts", "sparkles", "flowers", "gingham", "dots", "waves",
  "stripes", "checker", "confetti", "moons", "bows", "sunbursts",
];

type Member = {
  id: string;
  peerId: string;
  role: "host" | "guest";
};

type Photo = {
  id: string;
  url: string;
  takenAt: string;
};

type RoomMessage =
  | {
      type: "joined";
      roomId: string;
      role: "host" | "guest";
      memberId: string;
      peerId: string;
      partner: Member | null;
      members: Member[];
      iceServers: RTCIceServer[];
    }
  | { type: "partner-joined"; partner: Member; members: Member[] }
  | { type: "partner-left"; members: Member[] }
  | { type: "signal"; from: string; signal: SignalPayload }
  | { type: "error"; message: string };

type ConnectionStatus = "idle" | "connecting" | "waiting" | "paired" | "disconnected" | "error";
type BoothMode = "solo" | "duo";
type PhotoFormat = "square" | "portrait" | "landscape";
type StripLayout = "classic" | "grid" | "wide";
type StripLabel = "moment" | "best-day" | "just-us" | "good-times" | "custom" | "none";
type SignalPayload =
  | { type: "description"; description: RTCSessionDescriptionInit }
  | { type: "candidate"; candidate: RTCIceCandidateInit }
  | { type: "renegotiate" };

const themes: Theme[] = [
  { name: "Midnight", background: "#211d32", accent: "#f6a885", paper: "#382e45" },
  { name: "Matcha", background: "#e7eadc", accent: "#648d6e", paper: "#f8f8ef" },
  { name: "Peach", background: "#f2dfd8", accent: "#c56f58", paper: "#fff5ef" },
  { name: "Blue hour", background: "#dce7ef", accent: "#527caa", paper: "#f4f8fc" },
];
const stripPatterns: { pattern: ThemePattern; label: string; audience: BoothMode }[] = [
  { pattern: "hearts", label: "Hearts", audience: "duo" },
  { pattern: "sparkles", label: "Stardust", audience: "duo" },
  { pattern: "gingham", label: "Picnic", audience: "duo" },
  { pattern: "waves", label: "Sweet waves", audience: "duo" },
  { pattern: "bows", label: "Little bows", audience: "duo" },
  { pattern: "sunbursts", label: "Sunshine", audience: "duo" },
  { pattern: "flowers", label: "Wildflowers", audience: "solo" },
  { pattern: "dots", label: "Polka dots", audience: "solo" },
  { pattern: "confetti", label: "Confetti", audience: "solo" },
  { pattern: "moons", label: "Moon phases", audience: "solo" },
  { pattern: "checker", label: "Checkerboard", audience: "solo" },
  { pattern: "stripes", label: "Stripes", audience: "solo" },
];

const photoFormats: { id: PhotoFormat; label: string; ratio: number; ratioLabel: string; aspectRatio: string }[] = [
  { id: "square", label: "Square", ratio: 1, ratioLabel: "1:1", aspectRatio: "1 / 1" },
  { id: "portrait", label: "Portrait", ratio: 4 / 5, ratioLabel: "4:5", aspectRatio: "4 / 5" },
  { id: "landscape", label: "Landscape", ratio: 4 / 3, ratioLabel: "4:3", aspectRatio: "4 / 3" },
];

const stripLayouts: {
  id: StripLayout;
  label: string;
  description: string;
  canvasWidth: number | null;
  margin: number;
  top: number;
  gap: number;
  footer: number;
  columns: number;
  wideFrameHeight?: number;
}[] = [
  { id: "classic", label: "Classic", description: "Four frames in a tall keepsake strip", canvasWidth: 600, margin: 38, top: 184, gap: 22, footer: 180, columns: 1 },
  { id: "grid", label: "2 × 2 grid", description: "A balanced square-grid collage", canvasWidth: 1200, margin: 64, top: 210, gap: 24, footer: 180, columns: 2 },
  { id: "wide", label: "Wide strip", description: "All four moments side by side", canvasWidth: null, margin: 40, top: 180, gap: 20, footer: 170, columns: 4, wideFrameHeight: 360 },
];

const stripLabels: { id: StripLabel; label: string; text: string }[] = [
  { id: "moment", label: "Our little moment", text: "Our little moment" },
  { id: "best-day", label: "Best day ever", text: "Best day ever" },
  { id: "just-us", label: "Just us", text: "Just us" },
  { id: "good-times", label: "Good times", text: "Good times" },
  { id: "custom", label: "Custom label", text: "" },
  { id: "none", label: "No title", text: "" },
];

const PHOTO_LIMIT = 4;
const CAMERA_REQUEST_TIMEOUT_MS = 12_000;

function stripPatternImage(pattern: ThemePattern, accent: string) {
  const patternShapes: Record<ThemePattern, string> = {
    hearts: '<path d="M23 22c-8-7-18 5 0 18 18-13 8-25 0-18zm40 32c-6-5-14 4 0 14 14-10 6-19 0-14z" fill="ACCENT"/>',
    sparkles: '<path d="m21 8 4 12 12 4-12 4-4 12-4-12-12-4 12-4zm43 34 3 8 8 3-8 3-3 8-3-8-8-3 8-3z" fill="ACCENT"/><circle cx="55" cy="17" r="3" fill="ACCENT"/>',
    flowers: '<g fill="ACCENT"><circle cx="22" cy="21" r="5"/><circle cx="30" cy="21" r="5"/><circle cx="26" cy="14" r="5"/><circle cx="26" cy="28" r="5"/><circle cx="26" cy="21" r="3" fill="BG"/><circle cx="62" cy="59" r="4"/><circle cx="69" cy="59" r="4"/><circle cx="65.5" cy="53" r="4"/><circle cx="65.5" cy="65" r="4"/></g>',
    gingham: '<path d="M0 0h21v21H0zm42 42h21v21H42z" fill="ACCENT"/><path d="M21 0h21v84H21zM63 0h21v84H63zM0 21h84v21H0zM0 63h84v21H0z" fill="ACCENT" opacity=".5"/>',
    dots: '<circle cx="14" cy="14" r="3" fill="ACCENT"/><circle cx="56" cy="14" r="3" fill="ACCENT"/><circle cx="35" cy="35" r="3" fill="ACCENT"/><circle cx="14" cy="56" r="3" fill="ACCENT"/><circle cx="56" cy="56" r="3" fill="ACCENT"/>',
    waves: '<path d="M-10 22c14-14 28 14 42 0s28 14 42 0 28 14 42 0M-10 62c14-14 28 14 42 0s28 14 42 0 28 14 42 0" fill="none" stroke="ACCENT" stroke-width="3"/>',
    stripes: '<path d="M-20 20 20-20M-10 52 52-10M22 84 84 22M54 104 104 54" fill="none" stroke="ACCENT" stroke-width="5"/>',
    checker: '<path d="M0 0h21v21H0zm42 0h21v21H42zM21 21h21v21H21zm42 0h21v21H63zM0 42h21v21H0zm42 0h21v21H42zM21 63h21v21H21zm42 0h21v21H63z" fill="ACCENT"/>',
    confetti: '<path d="m15 12 5 2-4 10-5-2zm40 10 8-4 4 7-8 4zM29 55l3-9 7 2-3 9z" fill="ACCENT"/><circle cx="65" cy="62" r="4" fill="ACCENT"/><circle cx="18" cy="65" r="3" fill="ACCENT"/>',
    moons: '<path d="M29 11a18 18 0 1 0 18 29A20 20 0 0 1 29 11zm32 34a10 10 0 1 0 10 16 11 11 0 0 1-10-16z" fill="ACCENT"/><circle cx="58" cy="16" r="2.5" fill="ACCENT"/>',
    bows: '<path d="M14 22 31 13v18zm34-9 17 9-17 9z" fill="ACCENT"/><circle cx="39" cy="22" r="5" fill="ACCENT"/><path d="m51 61 12-7-2 13zm-24-7 12 7-10 6z" fill="ACCENT"/><circle cx="45" cy="61" r="4" fill="ACCENT"/>',
    sunbursts: '<g fill="none" stroke="ACCENT" stroke-width="3"><circle cx="22" cy="22" r="7"/><path d="M22 8v-6m0 40v-6M8 22H2m40 0h-6m-24-4-5-5m30 30-5-5m0-20 5-5M7 37l5-5"/><circle cx="64" cy="63" r="6"/><path d="M64 50v-5m0 36v-5M51 63h-5m36 0h-5"/></g>',
  };
  const shapes = patternShapes[pattern]
    .split("ACCENT").join(accent)
    .split("BG").join("#ffffff");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="84" height="84" viewBox="0 0 84 84"><g opacity=".26">${shapes}</g></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

function isThemePattern(value: unknown): value is ThemePattern {
  return typeof value === "string" && stripPatternIds.some((pattern) => pattern === value);
}

function getStripDimensions(layoutId: StripLayout, aspectRatio: number) {
  const layout = stripLayouts.find((item) => item.id === layoutId) ?? stripLayouts[0];
  const canvasWidth = layout.canvasWidth ?? Math.ceil(
    layout.margin * 2 +
    layout.columns * (layout.wideFrameHeight ?? 360) * aspectRatio +
    (layout.columns - 1) * layout.gap,
  );
  const frameWidth = layout.canvasWidth
    ? (canvasWidth - layout.margin * 2 - (layout.columns - 1) * layout.gap) / layout.columns
    : (layout.wideFrameHeight ?? 360) * aspectRatio;
  const frameHeight = frameWidth / aspectRatio;
  const rows = Math.ceil(PHOTO_LIMIT / layout.columns);
  const canvasHeight = Math.ceil(
    layout.top + rows * frameHeight + (rows - 1) * layout.gap + layout.footer,
  );

  return { layout, canvasWidth, canvasHeight, frameWidth, frameHeight };
}

async function createPhotostrip(
  photos: Photo[],
  background: string,
  accent: string,
  pattern: ThemePattern,
  layoutId: StripLayout,
  photoAspectRatio: number,
  label: string,
) {
  const dimensions = getStripDimensions(layoutId, photoAspectRatio);
  const canvas = document.createElement("canvas");
  canvas.width = dimensions.canvasWidth;
  canvas.height = dimensions.canvasHeight;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser could not create the photo strip.");

  context.fillStyle = background;
  context.fillRect(0, 0, canvas.width, canvas.height);

  const patternImage = new Image();
  patternImage.src = stripPatternImage(pattern, accent);
  await patternImage.decode();
  const canvasPattern = context.createPattern(patternImage, "repeat");
  if (!canvasPattern) throw new Error("The photo-strip pattern could not be rendered.");
  context.fillStyle = canvasPattern;
  context.fillRect(0, 0, canvas.width, canvas.height);

  const ink = readableInk(background);
  const muted = ink === "#282538" ? "#756b70" : "#c2b6c0";
  const centerX = canvas.width / 2;
  context.fillStyle = accent;
  context.beginPath();
  context.arc(centerX, 50, 5, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = ink;
  context.textAlign = "center";
  context.font = "600 16px 'Cascadia Code', Consolas, monospace";
  context.fillText("OURSTRIP  ·  PHOTO STRIP", centerX, 87);
  if (label) {
    context.font = "700 32px 'Aptos Display', 'Segoe UI', sans-serif";
    context.fillText(label, centerX, 132, canvas.width - 80);
  }
  context.fillStyle = muted;
  context.font = "14px 'Cascadia Code', Consolas, monospace";
  context.fillText("FOUR FRAMES, ONE GOOD MEMORY", centerX, 160);

  for (const [index, photo] of photos.entries()) {
    const image = new Image();
    image.src = photo.url;
    await image.decode();

    const column = index % dimensions.layout.columns;
    const row = Math.floor(index / dimensions.layout.columns);
    const x = dimensions.layout.margin + column * (dimensions.frameWidth + dimensions.layout.gap);
    const y = dimensions.layout.top + row * (dimensions.frameHeight + dimensions.layout.gap);
    context.save();
    context.beginPath();
    context.roundRect(x, y, dimensions.frameWidth, dimensions.frameHeight, 9);
    context.clip();

    const scale = Math.max(dimensions.frameWidth / image.width, dimensions.frameHeight / image.height);
    const width = image.width * scale;
    const height = image.height * scale;
    context.drawImage(image, x + (dimensions.frameWidth - width) / 2, y + (dimensions.frameHeight - height) / 2, width, height);
    context.restore();

    context.strokeStyle = `${ink}35`;
    context.lineWidth = 1;
    context.beginPath();
    context.roundRect(x, y, dimensions.frameWidth, dimensions.frameHeight, 9);
    context.stroke();

  }

  const footerY = canvas.height - 96;
  context.fillStyle = accent;
  context.fillRect(centerX - 52, footerY - 15, 104, 2);
  context.fillStyle = ink;
  context.textAlign = "center";
  context.font = "600 15px 'Aptos Display', 'Segoe UI', sans-serif";
  context.fillText("Thanks for making a little magic.", centerX, footerY + 17);
  context.fillStyle = muted;
  context.font = "12px 'Cascadia Code', Consolas, monospace";
  context.fillText(new Date().toLocaleDateString(), centerX, footerY + 44);
  context.font = "10px 'Cascadia Code', Consolas, monospace";
  context.fillText(`${dimensions.canvasWidth} × ${dimensions.canvasHeight} PX`, centerX, footerY + 66);
  context.fillStyle = accent;
  context.beginPath();
  context.arc(centerX, canvas.height - 20, 4, 0, Math.PI * 2);
  context.fill();

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("The photo strip could not be exported."));
    }, "image/jpeg", 0.94);
  });
}

function readableInk(hex: string) {
  const normalized = hex.replace("#", "");
  const parts = normalized.match(/.{2}/g);
  if (!parts || parts.length !== 3) return "#211d32";

  const [red, green, blue] = parts.map((part) => parseInt(part, 16) / 255);
  const luminance = [red, green, blue]
    .map((value) => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4))
    .reduce((total, value, index) => total + value * [0.2126, 0.7152, 0.0722][index], 0);

  return luminance > 0.42 ? "#282538" : "#fbf7f2";
}

function cameraPermissionError(origin: string) {
  return `Camera permission is blocked for ${origin}. Allow Camera in this site's settings and reload, or use the device camera/photo picker below.`;
}

async function queryCameraPermission() {
  if (!navigator.permissions?.query) return null;

  try {
    return await navigator.permissions.query({ name: "camera" as PermissionName });
  } catch (error) {
    if (
      error instanceof TypeError ||
      (error instanceof DOMException && error.name === "NotSupportedError")
    ) {
      return null;
    }
    throw error;
  }
}

function cameraAccessError(error: unknown, origin: string) {
  if (!(error instanceof Error)) return "Camera access was denied or failed.";

  if (error.name === "NotAllowedError" || error.name === "PermissionDeniedError") {
    return cameraPermissionError(origin);
  }
  if (error.name === "NotFoundError") {
    return "No camera was found. Connect or enable a camera, then try again.";
  }
  if (error.name === "NotReadableError") {
    return "The camera is busy or unavailable. Close other apps using it and try again.";
  }
  if (error.name === "SecurityError") {
    return "Camera access requires HTTPS or localhost. Open this site on a secure connection.";
  }

  return `Could not access the camera: ${error.message}`;
}

function createMemberId() {
  if (typeof crypto === "undefined" || typeof crypto.getRandomValues !== "function") {
    throw new Error("Secure random photo-booth IDs require HTTPS or localhost.");
  }

  const randomBytes = crypto.getRandomValues(new Uint8Array(16));
  const randomPart = Array.from(randomBytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `PB-${randomPart.toUpperCase()}`;
}

export default function App() {
  const [theme, setTheme] = useState<Theme>(themes[0]);
  const [stripPaper, setStripPaper] = useState(themes[0].paper);
  const [stripAccent, setStripAccent] = useState(themes[0].accent);
  const [stripPattern, setStripPattern] = useState<ThemePattern>("sparkles");
  const [hasStarted, setHasStarted] = useState(() => new URLSearchParams(window.location.search).has("room"));
  const [showWelcomeModeDialog, setShowWelcomeModeDialog] = useState(false);
  const [localMemberId] = useState(createMemberId);
  const [members, setMembers] = useState<Member[]>([]);
  const [memberId, setMemberId] = useState("");
  const [roomCode, setRoomCode] = useState("");
  const [roomRole, setRoomRole] = useState<"host" | "guest" | null>(null);
  const [boothMode, setBoothMode] = useState<BoothMode>("duo");
  const [photoFormat, setPhotoFormat] = useState<PhotoFormat>("square");
  const [stripLayout, setStripLayout] = useState<StripLayout>("classic");
  const [stripLabel, setStripLabel] = useState<StripLabel>("moment");
  const [customStripLabel, setCustomStripLabel] = useState("");
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>("idle");
  const [connectionError, setConnectionError] = useState("");
  const [inviteCopied, setInviteCopied] = useState(false);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState("");
  const [cameraOpening, setCameraOpening] = useState(false);
  const [cameraPreviewReady, setCameraPreviewReady] = useState(false);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [showStripEditor, setShowStripEditor] = useState(false);
  const [stripPreviewUrl, setStripPreviewUrl] = useState("");
  const [stripError, setStripError] = useState("");
  const [toastMessage, setToastMessage] = useState("");
  const [flash, setFlash] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const partnerVideoRef = useRef<HTMLVideoElement>(null);
  const devicePhotoInputRef = useRef<HTMLInputElement>(null);
  const photosRef = useRef<Photo[]>([]);
  const websocketRef = useRef<WebSocket | null>(null);
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const dataChannelRef = useRef<RTCDataChannel | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const roleRef = useRef<"host" | "guest" | null>(null);
  const partnerPeerIdRef = useRef("");
  const iceServersRef = useRef<RTCIceServer[]>([]);
  const pendingPhotosRef = useRef<Blob[]>([]);
  const incomingTransferRef = useRef<{ total: number; chunks: BlobPart[] } | null>(null);
  const photoSendQueueRef = useRef<Promise<void>>(Promise.resolve());
  const signalQueueRef = useRef<Promise<void>>(Promise.resolve());
  const pendingCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const offerInProgressRef = useRef(false);
  const negotiationQueuedRef = useRef(false);
  const guestNegotiationQueuedRef = useRef(false);
  const autoJoinAttemptedRef = useRef(false);
  const localStreamAddedRef = useRef(false);
  const cameraRequestInProgressRef = useRef(false);
  const cameraRequestIdRef = useRef(0);
  const toastTimeoutRef = useRef<number | undefined>(undefined);
  const hasGeneratedStripRef = useRef(false);

  const selectedPhotoFormat = photoFormats.find((format) => format.id === photoFormat) ?? photoFormats[0];
  const selectedStripLayout = stripLayouts.find((layout) => layout.id === stripLayout) ?? stripLayouts[0];
  const availableStripPatterns = stripPatterns.filter((preset) => preset.audience === boothMode);
  const stripTitle =
    stripLabel === "custom"
      ? customStripLabel.trim()
      : stripLabels.find((preset) => preset.id === stripLabel)?.text ?? "";
  const stripPhotoAspectRatio = selectedPhotoFormat.ratio * (boothMode === "duo" ? 2 : 1);
  const stripDimensions = getStripDimensions(stripLayout, stripPhotoAspectRatio);

  const themeStyle = {
    "--page": theme.background,
    "--ink": readableInk(theme.background),
    "--accent": theme.accent,
    "--strip-paper": stripPaper,
    "--strip-ink": readableInk(stripPaper),
  } as CSSProperties;

  function showToast(message: string) {
    setToastMessage(message);
    if (toastTimeoutRef.current !== undefined) window.clearTimeout(toastTimeoutRef.current);
    toastTimeoutRef.current = window.setTimeout(() => {
      setToastMessage("");
      toastTimeoutRef.current = undefined;
    }, 2800);
  }

  function handlePeerData(data: string | ArrayBuffer | Blob) {
    if (typeof data === "string") {
      try {
        const message = JSON.parse(data) as {
          type?: string;
          color?: string;
          total?: number;
          layout?: string;
          photoFormat?: string;
          stripLabel?: string;
          customStripLabel?: string;
          stripPattern?: string;
          stripAccent?: string;
        };
        if (message.type === "strip-paper" && typeof message.color === "string" && /^#[\da-f]{6}$/i.test(message.color)) {
          setStripPaper(message.color);
        }
        if (message.type === "strip-settings") {
          const receivedLayout = stripLayouts.find((layout) => layout.id === message.layout);
          const receivedFormat = photoFormats.find((format) => format.id === message.photoFormat);
          const receivedLabel = stripLabels.find((preset) => preset.id === message.stripLabel);
          if (
            !receivedLayout ||
            !receivedFormat ||
            !receivedLabel ||
            typeof message.color !== "string" ||
            !/^#[\da-f]{6}$/i.test(message.color) ||
            typeof message.customStripLabel !== "string" ||
            message.customStripLabel.length > 40 ||
            typeof message.stripAccent !== "string" ||
            !/^#[\da-f]{6}$/i.test(message.stripAccent) ||
            !isThemePattern(message.stripPattern)
          ) {
            setConnectionError("Your friend sent invalid photo-strip settings.");
            return;
          }
          setStripLayout(receivedLayout.id);
          setPhotoFormat(receivedFormat.id);
          setStripLabel(receivedLabel.id);
          setCustomStripLabel(message.customStripLabel);
          setStripPaper(message.color);
          setStripAccent(message.stripAccent);
          setStripPattern(message.stripPattern);
        }
        if (message.type === "photo-start") {
          if (!Number.isInteger(message.total) || !message.total || message.total > 256) {
            setConnectionError("Your friend sent an invalid photo.");
            return;
          }
          incomingTransferRef.current = { total: message.total, chunks: [] };
        }
      } catch {
        setConnectionError("A shared booth update could not be read.");
      }
      return;
    }

    const transfer = incomingTransferRef.current;
    if (!transfer) {
      setConnectionError("A shared photo arrived without its frame information.");
      return;
    }

    transfer.chunks.push(data);
    if (transfer.chunks.length < transfer.total) return;
    const imageBlob = new Blob(transfer.chunks, { type: "image/jpeg" });
    incomingTransferRef.current = null;
    const url = URL.createObjectURL(imageBlob);
    if (photosRef.current.length >= PHOTO_LIMIT) {
      URL.revokeObjectURL(url);
      return;
    }
    const nextPhotos = [...photosRef.current, { id: createMemberId(), url, takenAt: new Date().toLocaleTimeString() }];
    photosRef.current = nextPhotos;
    setPhotos(nextPhotos);
    showToast(`Frame ${nextPhotos.length} of ${PHOTO_LIMIT} received from your friend.`);
  }

  function sendSignal(partnerPeerId: string, signal: SignalPayload) {
    const socket = websocketRef.current;
    if (socket?.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ type: "signal", to: partnerPeerId, signal }));
    }
  }

  function sendPhotoToFriend(connection: RTCPeerConnection, photo: Blob) {
    photoSendQueueRef.current = photoSendQueueRef.current
      .then(async () => {
        const channel = dataChannelRef.current;
        if (peerConnectionRef.current !== connection) return;
        if (!channel || channel.readyState !== "open") {
          pendingPhotosRef.current.push(photo);
          return;
        }

        const bytes = new Uint8Array(await photo.arrayBuffer());
        const chunkSize = 48 * 1024;
        const total = Math.ceil(bytes.length / chunkSize);
        channel.send(JSON.stringify({ type: "photo-start", total }));
        for (let offset = 0; offset < bytes.length; offset += chunkSize) {
          if (channel.readyState !== "open") {
            pendingPhotosRef.current.push(photo);
            return;
          }
          channel.send(bytes.slice(offset, Math.min(offset + chunkSize, bytes.length)));
        }
      })
      .catch(() => setConnectionError("The photo was saved here but could not be shared."));
  }

  async function createPeerOffer(connection: RTCPeerConnection, partnerPeerId: string) {
    if (peerConnectionRef.current !== connection) return;
    if (connection.signalingState !== "stable" || offerInProgressRef.current) {
      negotiationQueuedRef.current = true;
      return;
    }

    offerInProgressRef.current = true;
    try {
      const offer = await connection.createOffer();
      if (peerConnectionRef.current !== connection || connection.signalingState !== "stable") return;
      await connection.setLocalDescription(offer);
      if (connection.localDescription) {
        sendSignal(partnerPeerId, { type: "description", description: connection.localDescription.toJSON() });
      }
    } catch (error) {
      if (peerConnectionRef.current === connection) {
        setConnectionStatus("error");
        setConnectionError(error instanceof Error ? `Could not start the camera connection: ${error.message}` : "Could not start the camera connection.");
      }
    } finally {
      offerInProgressRef.current = false;
    }
  }

  function receivePeerSignal(signal: SignalPayload, from: string) {
    signalQueueRef.current = signalQueueRef.current
      .then(async () => {
        const connection = peerConnectionRef.current;
        if (!connection || partnerPeerIdRef.current !== from) return;

        if (signal.type === "renegotiate") {
          if (roleRef.current === "host" && partnerPeerIdRef.current) {
            await createPeerOffer(connection, partnerPeerIdRef.current);
          }
          return;
        }

        if (signal.type === "candidate") {
          if (connection.remoteDescription) {
            await connection.addIceCandidate(signal.candidate);
          } else {
            pendingCandidatesRef.current.push(signal.candidate);
          }
          return;
        }

        await connection.setRemoteDescription(signal.description);
        for (const candidate of pendingCandidatesRef.current.splice(0)) {
          await connection.addIceCandidate(candidate);
        }
        if (signal.description.type === "offer") {
          await connection.setLocalDescription(await connection.createAnswer());
          if (connection.localDescription && partnerPeerIdRef.current) {
            sendSignal(partnerPeerIdRef.current, {
              type: "description",
              description: connection.localDescription.toJSON(),
            });
          }
        }
      })
      .catch((error: unknown) => {
        setConnectionStatus("error");
        setConnectionError(error instanceof Error ? `Could not connect to your friend: ${error.message}` : "Could not connect to your friend.");
      });
  }

  function closePeerConnection() {
    dataChannelRef.current?.close();
    dataChannelRef.current = null;
    peerConnectionRef.current?.close();
    peerConnectionRef.current = null;
    partnerPeerIdRef.current = "";
    localStreamAddedRef.current = false;
    pendingCandidatesRef.current = [];
    negotiationQueuedRef.current = false;
    guestNegotiationQueuedRef.current = false;
    offerInProgressRef.current = false;
  }

  function addLocalStreamToPeer(localStream: MediaStream) {
    const connection = peerConnectionRef.current;
    if (!connection || localStreamAddedRef.current) return;
    for (const track of localStream.getTracks()) connection.addTrack(track, localStream);
    localStreamAddedRef.current = true;
  }

  function setupPeerConnection(initiator: boolean, partnerPeerId: string) {
    closePeerConnection();
    if (typeof RTCPeerConnection === "undefined") {
      setConnectionStatus("error");
      setConnectionError("Live camera sharing is not supported by this browser.");
      return;
    }

    const connection = new RTCPeerConnection({ iceServers: iceServersRef.current });
    peerConnectionRef.current = connection;
    partnerPeerIdRef.current = partnerPeerId;
    signalQueueRef.current = Promise.resolve();
    setConnectionStatus("connecting");

    connection.onicecandidate = (event) => {
      if (event.candidate) sendSignal(partnerPeerId, { type: "candidate", candidate: event.candidate.toJSON() });
    };
    connection.ontrack = (event) => {
      if (event.streams[0]) setRemoteStream(event.streams[0]);
    };
    connection.onconnectionstatechange = () => {
      if (peerConnectionRef.current !== connection) return;
      if (connection.connectionState === "connected") setConnectionStatus("paired");
      if (connection.connectionState === "disconnected") setConnectionStatus("waiting");
      if (connection.connectionState === "failed") {
        setConnectionStatus("error");
        setConnectionError("The camera connection failed. Check your network and try again.");
      }
    };
    connection.oniceconnectionstatechange = () => {
      if (peerConnectionRef.current === connection && connection.iceConnectionState === "failed") {
        setConnectionStatus("error");
        setConnectionError("Could not find a direct camera route. Configure a TURN relay on the production server.");
      }
    };
    connection.ondatachannel = (event) => setupDataChannel(event.channel);
    if (initiator) setupDataChannel(connection.createDataChannel("ourstrip-photos"));
    connection.onnegotiationneeded = () => {
      if (roleRef.current === "host") {
        void createPeerOffer(connection, partnerPeerId);
      } else if (connection.signalingState === "stable") {
        sendSignal(partnerPeerId, { type: "renegotiate" });
      } else {
        guestNegotiationQueuedRef.current = true;
      }
    };
    connection.onsignalingstatechange = () => {
      if (connection.signalingState !== "stable") return;
      if (roleRef.current === "host" && negotiationQueuedRef.current) {
        negotiationQueuedRef.current = false;
        void createPeerOffer(connection, partnerPeerId);
      }
      if (roleRef.current === "guest" && guestNegotiationQueuedRef.current) {
        guestNegotiationQueuedRef.current = false;
        sendSignal(partnerPeerId, { type: "renegotiate" });
      }
    };
    if (localStreamRef.current) addLocalStreamToPeer(localStreamRef.current);
  }

  function setupDataChannel(channel: RTCDataChannel) {
    dataChannelRef.current = channel;
    channel.binaryType = "arraybuffer";
    channel.onopen = () => {
      setConnectionStatus("paired");
      const connection = peerConnectionRef.current;
      if (connection && roleRef.current === "host") {
        channel.send(JSON.stringify({ type: "strip-paper", color: stripPaper }));
      }
      for (const photo of pendingPhotosRef.current.splice(0)) {
        if (connection) sendPhotoToFriend(connection, photo);
      }
    };
    channel.onmessage = (event) => {
      if (typeof event.data === "string" || event.data instanceof Blob || event.data instanceof ArrayBuffer) {
        handlePeerData(event.data);
      } else {
        setConnectionError("Your friend sent an unsupported photo format.");
      }
    };
    channel.onerror = () => {
      if (dataChannelRef.current !== channel || channel.readyState === "closed") return;
      setConnectionError("The shared photo connection encountered an error.");
    };
  }

  function chooseBoothMode(mode: BoothMode) {
    const modeLocked =
      photosRef.current.length > 0 ||
      connectionStatus === "connecting" ||
      (boothMode === "duo" && roomRole !== null);
    if (mode === boothMode || modeLocked) return;

    stopCamera();
    setBoothMode(mode);
    const modePattern = stripPatterns.find((preset) => preset.audience === mode);
    if (modePattern) setStripPattern(modePattern.pattern);
    setConnectionError("");
    setCameraError("");
    setRoomCode("");
    setMembers([]);
    setRemoteStream(null);

    if (mode === "solo") {
      roleRef.current = "host";
      setRoomRole("host");
    } else {
      roleRef.current = null;
      setRoomRole(null);
    }
    setConnectionStatus("idle");
    showToast(`${mode === "solo" ? "Solo" : "Duo"} booth selected.`);
  }

  function startBooth(mode: BoothMode) {
    setBoothMode(mode);
    const modePattern = stripPatterns.find((preset) => preset.audience === mode);
    if (modePattern) setStripPattern(modePattern.pattern);
    setConnectionStatus("idle");
    setConnectionError("");
    setCameraError("");
    if (mode === "solo") {
      roleRef.current = "host";
      setRoomRole("host");
    } else {
      roleRef.current = null;
      setRoomRole(null);
    }
    setHasStarted(true);
    setShowWelcomeModeDialog(false);
    showToast(`${mode === "solo" ? "Solo" : "Duo"} booth ready.`);
  }

  function connectToRoom(value: string) {
    const normalizedCode = value.trim().toUpperCase();
    if (!/^PB-[A-Z0-9]{32}$/.test(normalizedCode)) {
      setConnectionError("Enter a valid 128-bit photo-booth invite ID.");
      setConnectionStatus("error");
      return;
    }

    cameraRequestIdRef.current += 1;
    cameraRequestInProgressRef.current = false;
    setCameraOpening(false);
    closePeerConnection();
    websocketRef.current?.close();
    roleRef.current = null;
    setRoomRole(null);
    setBoothMode("duo");
    setRemoteStream(null);
    setRoomCode("");
    setMemberId("");
    setMembers([]);
    setConnectionError("");
    setConnectionStatus("connecting");
    setHasStarted(true);
    window.history.replaceState(null, "", window.location.pathname);
    photosRef.current.forEach((photo) => URL.revokeObjectURL(photo.url));
    photosRef.current = [];
    setPhotos([]);
    setShowStripEditor(false);
    pendingPhotosRef.current = [];
    incomingTransferRef.current = null;
    photoSendQueueRef.current = Promise.resolve();

    const signalAddress = import.meta.env.VITE_SIGNAL_URL;
    if (!signalAddress && window.location.hostname.endsWith(".vercel.app")) {
      setConnectionStatus("error");
      setConnectionError(
        "This Vercel site needs a shared signaling server. Configure VITE_SIGNAL_URL with your WebSocket server URL, then redeploy.",
      );
      return;
    }

    let socketUrl: URL;
    try {
      socketUrl = new URL(signalAddress || "/api/signal", window.location.href);
    } catch {
      setConnectionStatus("error");
      setConnectionError("The photo-booth signaling server URL is invalid.");
      return;
    }
    if (socketUrl.protocol === "https:") socketUrl.protocol = "wss:";
    if (socketUrl.protocol === "http:") socketUrl.protocol = "ws:";
    if (socketUrl.protocol !== "wss:" && socketUrl.protocol !== "ws:") {
      setConnectionStatus("error");
      setConnectionError("The photo-booth signaling server URL must use WebSocket (ws or wss).");
      return;
    }
    const socket = new WebSocket(socketUrl);
    websocketRef.current = socket;

    socket.addEventListener("open", () => {
      if (websocketRef.current !== socket) return;
      socket.send(
        JSON.stringify({
          type: "join",
          roomId: normalizedCode,
          memberId: localMemberId,
          peerId: createMemberId(),
        }),
      );
    });
    socket.addEventListener("message", (event: MessageEvent<string>) => {
      if (websocketRef.current !== socket) return;
      let message: RoomMessage;
      try {
        message = JSON.parse(event.data) as RoomMessage;
      } catch {
        setConnectionError("The photo-booth server sent an invalid response.");
        return;
      }

      if (message.type === "error") {
        setConnectionError(message.message);
        setConnectionStatus("error");
        return;
      }

      if (message.type === "joined") {
        roleRef.current = message.role;
        iceServersRef.current = message.iceServers;
        setRoomRole(message.role);
        setRoomCode(message.roomId);
        window.history.replaceState(null, "", `${window.location.pathname}?room=${message.roomId}`);
        setMembers(message.members);
        setConnectionError("");
        setConnectionStatus(message.partner ? "connecting" : "waiting");
        if (message.role === "guest" && message.partner) {
          setupPeerConnection(false, message.partner.peerId);
        }
        return;
      }

      if (message.type === "partner-joined") {
        setMembers(message.members);
        if (roleRef.current === "host") setupPeerConnection(true, message.partner.peerId);
        return;
      }

      if (message.type === "partner-left") {
        closePeerConnection();
        setRemoteStream(null);
        setMembers(message.members);
        const localMember = message.members.find((member) => member.id === localMemberId);
        if (localMember) {
          roleRef.current = localMember.role;
          setRoomRole(localMember.role);
        }
        setConnectionStatus("waiting");
        setConnectionError("Your friend left the booth. Share the invite ID to reconnect.");
        return;
      }

      if (message.type === "signal") {
        receivePeerSignal(message.signal, message.from);
      }
    });
    socket.addEventListener("error", () => {
      setConnectionStatus("error");
      setConnectionError(
        `Could not reach the photo-booth server at ${socketUrl.host}. Check the signaling service URL and confirm that its server is running.`,
      );
    });
    socket.addEventListener("close", () => {
      if (websocketRef.current === socket && roleRef.current) {
        setConnectionStatus("disconnected");
        setConnectionError("Your booth connection ended. Rejoin with the invite ID.");
      }
    });
  }

  function createInviteRoom() {
    let inviteCode = createMemberId();
    while (inviteCode === localMemberId) inviteCode = createMemberId();
    connectToRoom(inviteCode);
  }

  function joinWithId(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!memberId.trim()) return;
    connectToRoom(memberId);
  }

  async function copyInviteLink() {
    if (!roomCode) return;
    const inviteUrl = new URL(window.location.href);
    inviteUrl.searchParams.set("room", roomCode);
    try {
      await navigator.clipboard.writeText(inviteUrl.toString());
      setInviteCopied(true);
      window.setTimeout(() => setInviteCopied(false), 1800);
      setConnectionError("");
    } catch {
      setConnectionError("Clipboard access was blocked. Share this invite ID instead: " + roomCode);
    }
  }

  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);

  useEffect(() => {
    const inviteCode = new URLSearchParams(window.location.search).get("room");
    if (!inviteCode || autoJoinAttemptedRef.current) return;
    autoJoinAttemptedRef.current = true;
    connectToRoom(inviteCode);
  }, []);

  useEffect(() => {
    if (photos.length === PHOTO_LIMIT) setShowStripEditor(true);
  }, [photos.length]);

  useEffect(() => {
    if (remoteStream && partnerVideoRef.current) {
      partnerVideoRef.current.srcObject = remoteStream;
      void partnerVideoRef.current.play().catch(() => {
        setCameraError("Your friend's camera is connected, but its preview could not start.");
      });
    }

    return () => {
      if (partnerVideoRef.current) partnerVideoRef.current.srcObject = null;
    };
  }, [remoteStream]);

  useEffect(() => {
    if (roomRole === "host" && dataChannelRef.current?.readyState === "open") {
      try {
        dataChannelRef.current.send(JSON.stringify({ type: "strip-paper", color: stripPaper }));
        dataChannelRef.current.send(JSON.stringify({
          type: "strip-settings",
          color: stripPaper,
          layout: stripLayout,
          photoFormat,
          stripLabel,
          customStripLabel,
          stripAccent,
          stripPattern,
        }));
      } catch {
        setConnectionError("The photo-strip settings could not be shared with your friend.");
      }
    }
  }, [connectionStatus, customStripLabel, photoFormat, roomRole, stripAccent, stripLabel, stripLayout, stripPaper, stripPattern]);

  useEffect(() => {
    if (!showStripEditor) return;

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setShowStripEditor(false);
        showToast("Photostrip editor closed.");
      }
    }

    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [showStripEditor]);

  useEffect(() => {
    if (!showWelcomeModeDialog) return;

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setShowWelcomeModeDialog(false);
    }

    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [showWelcomeModeDialog]);

  useEffect(
    () => () => {
      photosRef.current.forEach((photo) => URL.revokeObjectURL(photo.url));
      if (toastTimeoutRef.current !== undefined) window.clearTimeout(toastTimeoutRef.current);
    },
    [],
  );

  useEffect(() => {
    if (photos.length !== PHOTO_LIMIT) {
      hasGeneratedStripRef.current = false;
      setStripPreviewUrl("");
      setStripError("");
      return;
    }

    let active = true;
    let previewUrl = "";
    const shouldToastReady = !hasGeneratedStripRef.current;
    setStripPreviewUrl("");
    setStripError("");
    const generationTimeout = window.setTimeout(() => {
      void createPhotostrip(
        photos,
        stripPaper,
        stripAccent,
        stripPattern,
        stripLayout,
        stripPhotoAspectRatio,
        stripTitle,
      )
        .then((blob) => {
          if (!active) return;
          previewUrl = URL.createObjectURL(blob);
          setStripPreviewUrl(previewUrl);
          if (shouldToastReady) {
            hasGeneratedStripRef.current = true;
            showToast("Your photostrip is ready to customize.");
          }
        })
        .catch((error: unknown) => {
          if (active) {
            const message = error instanceof Error ? error.message : "The photo strip could not be generated.";
            setStripError(message);
            showToast(message);
          }
        });
    }, 140);

    return () => {
      active = false;
      window.clearTimeout(generationTimeout);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [photos, stripAccent, stripPattern, stripPhotoAspectRatio, stripLayout, stripPaper, stripTitle]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !stream) return;

    setCameraPreviewReady(false);
    video.srcObject = stream;
    const markPreviewReady = () => {
      setCameraPreviewReady(true);
      setCameraError("");
    };
    video.addEventListener("loadeddata", markPreviewReady);
    video.addEventListener("playing", markPreviewReady);

    const previewTimeout = window.setTimeout(() => {
      if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
        setCameraError(
          "The camera opened but no video is arriving. Check camera access in your browser and device settings.",
        );
      }
    }, 10000);

    void video.play().catch((error: unknown) => {
      setCameraError(
        `The camera opened, but the preview could not start: ${
          error instanceof Error ? error.message : "unknown playback error"
        }`,
      );
    });

    return () => {
      window.clearTimeout(previewTimeout);
      video.removeEventListener("loadeddata", markPreviewReady);
      video.removeEventListener("playing", markPreviewReady);
      video.srcObject = null;
    };
  }, [stream]);

  useEffect(
    () => () => {
      stream?.getTracks().forEach((track) => track.stop());
    },
    [stream],
  );

  async function openCamera() {
    setCameraError("");
    if (!roomRole) {
      setCameraError("Create a photo-booth invite or join a friend's invite first.");
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError("Live camera access is unavailable. Use the device camera/photo picker below, or open this page on localhost or over HTTPS.");
      return;
    }
    if (cameraRequestInProgressRef.current) return;

    cameraRequestInProgressRef.current = true;
    const requestId = ++cameraRequestIdRef.current;
    setCameraOpening(true);
    const requestTimeout = window.setTimeout(() => {
      if (cameraRequestIdRef.current !== requestId) return;
      cameraRequestIdRef.current += 1;
      cameraRequestInProgressRef.current = false;
      setCameraOpening(false);
      setCameraError(cameraPermissionError(window.location.origin));
    }, CAMERA_REQUEST_TIMEOUT_MS);

    try {
      const permission = await queryCameraPermission();
      if (cameraRequestIdRef.current !== requestId) return;
      if (permission?.state === "denied") {
        setCameraError(cameraPermissionError(window.location.origin));
        return;
      }

      const nextStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "user" },
          width: { ideal: 1280 },
          height: { ideal: 720 },
          frameRate: { ideal: 30, max: 30 },
        },
        audio: false,
      });
      if (cameraRequestIdRef.current !== requestId || !roleRef.current) {
        nextStream.getTracks().forEach((track) => track.stop());
        return;
      }
      localStreamRef.current = nextStream;
      try {
        addLocalStreamToPeer(nextStream);
      } catch (error) {
        nextStream.getTracks().forEach((track) => track.stop());
        localStreamRef.current = null;
        throw error;
      }
      setStream(nextStream);
    } catch (error) {
      if (cameraRequestIdRef.current === requestId) {
        setCameraError(cameraAccessError(error, window.location.origin));
      }
    } finally {
      window.clearTimeout(requestTimeout);
      if (cameraRequestIdRef.current === requestId) {
        cameraRequestInProgressRef.current = false;
        setCameraOpening(false);
      }
    }
  }

  function stopCamera() {
    cameraRequestIdRef.current += 1;
    cameraRequestInProgressRef.current = false;
    setCameraOpening(false);
    const connection = peerConnectionRef.current;
    if (stream && connection && localStreamAddedRef.current) {
      try {
        for (const track of stream.getTracks()) {
          const sender = connection.getSenders().find((item) => item.track === track);
          if (sender) connection.removeTrack(sender);
        }
      } catch (error) {
        setConnectionError(
          error instanceof Error ? `Could not disconnect your camera: ${error.message}` : "Could not disconnect your camera.",
        );
      }
    }
    stream?.getTracks().forEach((track) => track.stop());
    localStreamRef.current = null;
    localStreamAddedRef.current = false;
    setStream(null);
  }

  const savePhotoBlob = useCallback((blob: Blob) => {
    if (roomRole !== "host") {
      setCameraError("The booth host takes the shared photo-strip captures.");
      showToast("Only the booth host can add photos.");
      return;
    }
    if (photosRef.current.length >= PHOTO_LIMIT) {
      setShowStripEditor(true);
      showToast("All four photos are captured. Customize your photostrip.");
      return;
    }

    setCameraError("");
    const photoUrl = URL.createObjectURL(blob);
    const nextPhotos = [...photosRef.current, { id: createMemberId(), url: photoUrl, takenAt: new Date().toLocaleTimeString() }];
    photosRef.current = nextPhotos;
    setPhotos(nextPhotos);
    showToast(`Frame ${nextPhotos.length} of ${PHOTO_LIMIT} captured.`);
    const connection = peerConnectionRef.current;
    if (connection && roomRole === "host") {
      sendPhotoToFriend(connection, blob);
    } else if (boothMode === "duo" && roomRole === "host") {
      pendingPhotosRef.current.push(blob);
    }
    setFlash(true);
    window.setTimeout(() => setFlash(false), 180);
  }, [boothMode, roomRole]);

  function captureFromDevice(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setCameraError("Choose an image or take a photo with your device camera.");
      showToast("Choose an image file to add a frame.");
      return;
    }
    savePhotoBlob(file);
  }

  const capturePhoto = useCallback(() => {
    const video = videoRef.current;
    if (roomRole !== "host") {
      setCameraError("The booth host takes the shared photo-strip captures.");
      showToast("Only the booth host can add photos.");
      return;
    }
    if (photosRef.current.length >= PHOTO_LIMIT) {
      setShowStripEditor(true);
      showToast("All four photos are captured. Customize your photostrip.");
      return;
    }
    if (!video || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
      setCameraError("Start the camera and wait for the preview before taking a photo.");
      showToast("Wait for the camera preview before taking a photo.");
      return;
    }

    const canvas = document.createElement("canvas");
    const partnerVideo = partnerVideoRef.current;
    const partnerIsLive = Boolean(
      remoteStream && partnerVideo && partnerVideo.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA,
    );
    const sources = partnerIsLive && partnerVideo ? [video, partnerVideo] : [video];
    const frameHeight = Math.floor(Math.min(
      ...sources.map((source) => Math.min(source.videoHeight, source.videoWidth / selectedPhotoFormat.ratio)),
    ));
    const frameWidth = Math.round(frameHeight * selectedPhotoFormat.ratio);
    const photoGap = partnerIsLive ? 10 : 0;
    canvas.width = frameWidth * sources.length + photoGap;
    canvas.height = frameHeight;
    const context = canvas.getContext("2d");
    if (!context || frameWidth === 0 || frameHeight === 0) {
      setCameraError("The camera frame could not be captured. Please try again.");
      showToast("The camera frame could not be captured.");
      return;
    }

    const drawMirroredVideo = (source: HTMLVideoElement, x: number) => {
      const sourceWidth = Math.min(source.videoWidth, source.videoHeight * selectedPhotoFormat.ratio);
      const sourceHeight = sourceWidth / selectedPhotoFormat.ratio;
      const sourceX = (source.videoWidth - sourceWidth) / 2;
      const sourceY = (source.videoHeight - sourceHeight) / 2;
      context.save();
      context.translate(x + frameWidth, 0);
      context.scale(-1, 1);
      context.drawImage(
        source,
        sourceX,
        sourceY,
        sourceWidth,
        sourceHeight,
        0,
        0,
        frameWidth,
        frameHeight,
      );
      context.restore();
    };
    drawMirroredVideo(video, 0);
    if (partnerIsLive && partnerVideo) drawMirroredVideo(partnerVideo, frameWidth + photoGap);
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setCameraError("The photo could not be saved. Please try again.");
          showToast("The photo could not be saved. Please try again.");
          return;
        }
        savePhotoBlob(blob);
      },
      "image/jpeg",
      0.92,
    );
  }, [remoteStream, roomRole, savePhotoBlob, selectedPhotoFormat.ratio]);

  useEffect(() => {
    if (!stream || roomRole !== "host") return;

    function captureOnSpace(event: KeyboardEvent) {
      if (event.code !== "Space") return;
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        target.closest("input, textarea, select, button, a, [contenteditable='true']")
      ) {
        return;
      }
      event.preventDefault();
      capturePhoto();
    }

    window.addEventListener("keydown", captureOnSpace);
    return () => window.removeEventListener("keydown", captureOnSpace);
  }, [capturePhoto, roomRole, stream]);

  function removePhoto(photo: Photo) {
    URL.revokeObjectURL(photo.url);
    const nextPhotos = photosRef.current.filter((item) => item.id !== photo.id);
    photosRef.current = nextPhotos;
    setPhotos(nextPhotos);
    showToast("Photo removed from the strip.");
  }

  function downloadPhotostrip() {
    if (!stripPreviewUrl) return;
    const link = document.createElement("a");
    link.href = stripPreviewUrl;
    link.download = `ourstrip-${stripLayout}.jpg`;
    link.click();
    showToast("Your photostrip download has started.");
  }

  function returnToWelcome() {
    stopCamera();
    closePeerConnection();
    websocketRef.current?.close();
    websocketRef.current = null;
    roleRef.current = null;
    setRemoteStream(null);
    setRoomRole(null);
    setBoothMode("duo");
    setRoomCode("");
    setMembers([]);
    setConnectionStatus("idle");
    setConnectionError("");
    setCameraError("");
    setHasStarted(false);
    window.history.replaceState(null, "", window.location.pathname);
  }

  const boothModeLocked =
    photos.length > 0 ||
    connectionStatus === "connecting" ||
    (boothMode === "duo" && roomRole !== null);

  if (!hasStarted) {
    return (
      <div className="app-shell welcome-shell" style={themeStyle}>
        <header className="topbar">
          <a
            className="brand"
            href="#"
            aria-label="OurStrip home"
            onClick={(event) => {
              event.preventDefault();
            }}
          >
            <span className="brand-mark" aria-hidden="true"><span /><span /><span /><span /></span>
            <span>ourstrip</span>
          </a>
          <div className="topbar-meta"><span className="live-dot" /><span>A LITTLE SPACE TO PLAY</span></div>
          <span className="room-code">PHOTO BOOTH FOR ONE OR TWO</span>
        </header>
        <main className="landing">
          <section className="landing-copy">
            <p className="eyebrow"><span className="landing-sparkle">✳</span> YOUR MOMENT STARTS HERE</p>
            <h1>Four frames.<br />One <span>good memory.</span></h1>
            <p className="landing-description">
              Step in, find your light, and let the camera do its thing. We&apos;ll turn your four favorite
              moments into a photo strip worth keeping.
            </p>
            <button className="start-camera-button landing-button" type="button" onClick={() => setShowWelcomeModeDialog(true)}>
              Let&apos;s make a photo strip <span aria-hidden="true">↗</span>
            </button>
            <p className="landing-note"><span className="landing-lock" aria-hidden="true">✳</span> Choose solo or duo · Your photos stay private</p>
          </section>
          <div className="landing-art" aria-label="Preview of a four-picture photo strip">
            <div className="landing-orbit landing-orbit-one" />
            <div className="landing-orbit landing-orbit-two" />
            <div className="sample-strip">
              <span className="sample-strip-heading">OURSTRIP</span>
              <span className="sample-strip-title">little moments</span>
              <div className="sample-photo sample-photo-one"><span>☼</span></div>
              <div className="sample-photo sample-photo-two"><span>✿</span></div>
              <div className="sample-photo sample-photo-three"><span>☁</span></div>
              <div className="sample-photo sample-photo-four"><span>✦</span></div>
              <span className="sample-strip-footer">FOUR FRAMES, ONE MEMORY</span>
            </div>
            <span className="landing-sticker sticker-one">say cheese!</span>
            <span className="landing-sticker sticker-two">✳</span>
            <span className="landing-sticker sticker-three">04 <small>SNAPS</small></span>
          </div>
        </main>
        {showWelcomeModeDialog && (
          <div
            className="welcome-mode-backdrop"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setShowWelcomeModeDialog(false);
            }}
          >
            <section className="welcome-mode-dialog" role="dialog" aria-modal="true" aria-labelledby="welcome-mode-title">
              <button
                className="editor-close welcome-mode-close"
                type="button"
                onClick={() => setShowWelcomeModeDialog(false)}
                aria-label="Close booth mode selection"
              >
                ×
              </button>
              <p className="eyebrow">MAKE IT YOUR MOMENT</p>
              <h2 id="welcome-mode-title">Who&apos;s in the booth?</h2>
              <p>Pick a mode now. You can choose your colors and photostrip style next.</p>
              <div className="welcome-mode-options">
                <button type="button" onClick={() => startBooth("solo")}>
                  <span className="mode-option-icon" aria-hidden="true">◉</span>
                  <strong>Solo</strong>
                  <small>One camera, four frames, just for you.</small>
                </button>
                <button type="button" onClick={() => startBooth("duo")}>
                  <span className="mode-option-icon" aria-hidden="true">◎</span>
                  <strong>Duo</strong>
                  <small>Invite a friend and make it together.</small>
                </button>
              </div>
            </section>
          </div>
        )}
        <footer className="landing-footer"><span>OURSTRIP · MADE FOR THE GOOD STUFF</span><span>Pick a mood. Pose. Repeat.</span></footer>
        {toastMessage && <div className="app-toast" role="status" aria-live="polite">{toastMessage}</div>}
      </div>
    );
  }

  return (
    <div className="app-shell" style={themeStyle}>
      <header className="topbar">
        <a
          className="brand"
          href="#"
          aria-label="Return to welcome page"
          onClick={(event) => {
            event.preventDefault();
            returnToWelcome();
          }}
        >
          <span className="brand-mark" aria-hidden="true">
            <span />
            <span />
            <span />
            <span />
          </span>
          <span>ourstrip</span>
        </a>
        <div className="topbar-meta">
          <span className="live-dot" />
          <span>{boothMode === "solo" ? "YOUR SOLO BOOTH" : "YOUR PRIVATE BOOTH"}</span>
          <span className="topbar-divider" />
          <span className="room-code">{boothMode === "solo" ? "SOLO MODE" : roomCode || "CREATE A ROOM"}</span>
        </div>
        <button className="avatar-button" type="button" aria-label="Current booth">
          <span>F</span>
        </button>
      </header>

      <main className="page-content">
        <section className="welcome-row">
          <div>
            <p className="eyebrow">A LITTLE SPACE TO PLAY</p>
            <h1>
              Make it a <span>moment.</span>
            </h1>
            <p className="welcome-copy">Good light, good company, and room for one more take.</p>
          </div>
          <div className="session-pill">
            <span className="session-icon" aria-hidden="true">✳</span>
            <span>
              <strong>{boothMode === "solo" ? "Solo booth" : "Just for you two"}</strong>
              <small>{boothMode === "solo" ? "Your own four-frame photo strip" : "Up to 2 people in this booth"}</small>
            </span>
          </div>
        </section>

        <div className="workspace-grid">
          <aside className="side-panel">
            <section className="panel-section members-section">
              <div className="section-heading">
                <div>
                  <p className="eyebrow">{boothMode === "solo" ? "YOUR SOLO BOOTH" : "YOUR PRIVATE BOOTH"}</p>
                  <h2>{boothMode === "solo" ? "Take photos solo" : "Invite a friend"}</h2>
                </div>
                {boothMode === "duo" && <span className="count-badge">{members.length}/2</span>}
              </div>

              <div className="booth-mode-picker" role="group" aria-label="Choose solo or duo booth">
                {(["solo", "duo"] as const).map((mode) => (
                  <button
                    className={`booth-mode-option ${boothMode === mode ? "booth-mode-selected" : ""}`}
                    type="button"
                    aria-pressed={boothMode === mode}
                    disabled={boothModeLocked && boothMode !== mode}
                    key={mode}
                    onClick={() => chooseBoothMode(mode)}
                  >
                    <strong>{mode === "solo" ? "Solo" : "Duo"}</strong>
                    <small>{mode === "solo" ? "Just me" : "Invite a friend"}</small>
                  </button>
                ))}
              </div>

              {boothMode === "duo" ? (
                <>
                  <div className="member-list">
                    {[0, 1].map((slot) => {
                      const member = members[slot];
                      return (
                        <div className={`member-card ${member ? "member-active" : "member-empty"}`} key={slot}>
                          <span className="member-avatar" aria-hidden="true">
                            {member ? member.id.slice(0, 1).toUpperCase() : <span className="plus-mark">+</span>}
                          </span>
                          <span className="member-details">
                            <strong>{member ? member.id : slot === 0 ? "Create a booth" : "Waiting for your friend"}</strong>
                            <small>
                              {member
                                ? `${member.id === localMemberId ? "You" : "Friend"} · ${member.role === "host" ? "Host" : "Guest"}`
                                : "Invite someone with a random ID"}
                            </small>
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  <form className="join-form" onSubmit={joinWithId}>
                    <label htmlFor="member-id">Join with an invite ID</label>
                    <div className="input-wrap">
                      <input
                        id="member-id"
                        value={memberId}
                        onChange={(event) => setMemberId(event.target.value)}
                        placeholder="Paste your invite ID"
                        maxLength={36}
                        disabled={connectionStatus === "connecting"}
                      />
                      <button type="submit" disabled={!memberId.trim() || connectionStatus === "connecting"} aria-label="Join booth with ID">
                        ↗
                      </button>
                    </div>
                  </form>
                  <button
                    className="random-button"
                    type="button"
                    onClick={createInviteRoom}
                    disabled={connectionStatus === "connecting" || connectionStatus === "paired"}
                  >
                    <span aria-hidden="true">✦</span>
                    Generate a random invite ID
                  </button>
                  {roomCode && (
                    <div className="invite-card">
                      <div className={`connection-dot connection-${connectionStatus}`} />
                      <span className="connection-label">
                        {connectionStatus === "paired"
                          ? "Your friend is here"
                          : connectionStatus === "waiting"
                            ? "Waiting for your friend"
                            : connectionStatus === "connecting"
                              ? "Connecting your cameras"
                              : connectionStatus === "disconnected"
                                ? "Connection ended"
                                : "Invite ready"}
                      </span>
                      <strong className="invite-code">{roomCode}</strong>
                      <button className="copy-invite-button" type="button" onClick={() => void copyInviteLink()}>
                        {inviteCopied ? "Link copied!" : "Copy invite link"}
                      </button>
                    </div>
                  )}
                  {connectionError && <p className="member-error" role="alert">{connectionError}</p>}
                  <p className="privacy-note">Share this random invite ID or link. Both cameras connect peer-to-peer.</p>
                </>
              ) : (
                <div className="solo-mode-note" role="status">
                  <strong>Solo photo booth</strong>
                  <span>Turn on your camera and capture four frames in your chosen format. No invite is needed.</span>
                </div>
              )}
            </section>

            <section className="panel-section theme-section">
              <div className="section-heading">
                <div>
                  <p className="eyebrow">SET THE MOOD</p>
                  <h2>Booth theme</h2>
                </div>
                <span className="theme-sparkle" aria-hidden="true">✧</span>
              </div>

              <div className="theme-list">
                {themes.map((preset) => (
                  <button
                    className={`theme-option ${theme.name === preset.name ? "theme-selected" : ""}`}
                    type="button"
                    key={preset.name}
                    aria-pressed={theme.name === preset.name}
                    onClick={() => {
                      setTheme(preset);
                      setStripPaper(preset.paper);
                      setStripAccent(preset.accent);
                    }}
                  >
                    <span className="theme-swatch" style={{ backgroundColor: preset.background }}>
                      <span style={{ backgroundColor: preset.accent }} />
                    </span>
                    <span>{preset.name}</span>
                    {theme.name === preset.name && <span className="theme-check" aria-hidden="true">✓</span>}
                  </button>
                ))}
              </div>

              <div className="custom-colors">
                <label>
                  <span>Page color</span>
                  <input
                    type="color"
                    aria-label="Choose booth background color"
                    value={theme.background}
                    onChange={(event) =>
                      setTheme((current) => ({ ...current, name: "Custom", background: event.target.value }))
                    }
                  />
                </label>
                <label>
                  <span>Accent</span>
                  <input
                    type="color"
                    aria-label="Choose booth accent color"
                    value={theme.accent}
                    onChange={(event) => {
                      setTheme((current) => ({ ...current, name: "Custom", accent: event.target.value }));
                      setStripAccent(event.target.value);
                    }}
                  />
                </label>
              </div>
              {theme.name === "Custom" && <p className="custom-label">Custom page theme applied</p>}
            </section>
          </aside>

          <section className="booth-panel">
            <div className="booth-toolbar">
              <div className="booth-title">
                <span className="camera-icon" aria-hidden="true">◎</span>
                <span>
                  <strong>The photo room</strong>
                  <small>{boothMode === "solo" ? `${selectedPhotoFormat.ratioLabel} solo preview` : `${selectedPhotoFormat.ratioLabel} camera previews`}</small>
                </span>
              </div>
              <span className="photo-count">{photos.length}/{PHOTO_LIMIT} FRAMES</span>
            </div>

            <div className={`camera-stage camera-stage-${boothMode} ${stream || remoteStream ? "camera-live" : ""} ${flash ? "camera-flash" : ""}`}>
              {stream || remoteStream ? (
                <div className={`camera-feed-grid ${stream && remoteStream ? "camera-feed-paired" : ""}`}>
                  {stream && (
                    <div className="camera-feed-cell" style={{ aspectRatio: selectedPhotoFormat.aspectRatio }}>
                      <video ref={videoRef} autoPlay muted playsInline aria-label="Your live camera preview" />
                    </div>
                  )}
                  {remoteStream && (
                    <div className="camera-feed-cell" style={{ aspectRatio: selectedPhotoFormat.aspectRatio }}>
                      <video ref={partnerVideoRef} autoPlay muted playsInline aria-label="Your friend's live camera preview" />
                    </div>
                  )}
                </div>
              ) : (
                <div className="camera-placeholder">
                  <div className="placeholder-orbit orbit-one" />
                  <div className="placeholder-orbit orbit-two" />
                  <div className="placeholder-camera">
                    <span className="placeholder-lens" />
                    <span className="placeholder-flash" />
                  </div>
                  <p>YOUR NEXT FAVORITE PHOTO</p>
                  <small>{roomRole ? "Turn on the camera when you&apos;re ready" : "Create or join a booth to get started"}</small>
                </div>
              )}
              {stream && !cameraPreviewReady && (
                <div className="camera-preview-status" role="status">
                  {cameraError ? "CAMERA PREVIEW UNAVAILABLE" : "STARTING CAMERA PREVIEW"}
                </div>
              )}
              <span className="stage-corner corner-tl" />
              <span className="stage-corner corner-tr" />
              <span className="stage-corner corner-bl" />
              <span className="stage-corner corner-br" />
              <div className="stage-label">
                <span className={stream || remoteStream ? "live-dot" : "standby-dot"} />
                {stream || remoteStream ? "LIVE PREVIEW" : "CAMERA STANDBY"}
              </div>
              {stream && <span className="mirror-label">MIRROR ON</span>}
              {remoteStream && <span className="partner-camera-label">FRIEND IS HERE</span>}
            </div>

            <div className="photo-format-toolbar">
              <div className="photo-format-heading">
                <strong>Photo format</strong>
                <small>{selectedPhotoFormat.ratioLabel} frame · fits your screen</small>
              </div>
              <div className="photo-format-options" role="group" aria-label="Choose photo format">
                {photoFormats.map((format) => (
                  <button
                    className={`photo-format-option ${photoFormat === format.id ? "photo-format-selected" : ""}`}
                    type="button"
                    key={format.id}
                    aria-pressed={photoFormat === format.id}
                    disabled={photos.length > 0 || roomRole === "guest"}
                    onClick={() => {
                      setPhotoFormat(format.id);
                      showToast(`${format.label} ${format.ratioLabel} format selected.`);
                    }}
                  >
                    <span className={`photo-format-icon photo-format-icon-${format.id}`} aria-hidden="true" />
                    <span>{format.label}</span>
                    <small>{format.ratioLabel}</small>
                  </button>
                ))}
              </div>
            </div>

            {cameraError && <p className="feedback-message" role="alert">{cameraError}</p>}

            <div className="camera-controls">
              <div className="control-hint">
                {cameraOpening ? (
                  <span role="status">Allow camera access in your browser prompt</span>
                ) : roomRole === "host" && photos.length < PHOTO_LIMIT ? (
                  <>
                    <span className="keyboard-key">SPACE</span>
                    <span>for frame {photos.length + 1}</span>
                  </>
                ) : roomRole === "host" ? (
                  <span>4 frames captured</span>
                ) : roomRole === "guest" ? (
                  <span>Host takes the shared photos</span>
                ) : (
                  <span>Join a booth to take photos</span>
                )}
              </div>
              {stream && roomRole === "host" ? (
                <button
                  className={`shutter-button ${photos.length >= PHOTO_LIMIT ? "shutter-complete" : ""}`}
                  type="button"
                  onClick={capturePhoto}
                  aria-label={photos.length >= PHOTO_LIMIT ? "All four photos captured" : `Take photo ${photos.length + 1} of ${PHOTO_LIMIT}`}
                  disabled={photos.length >= PHOTO_LIMIT}
                >
                  {photos.length >= PHOTO_LIMIT ? <span className="shutter-done">✓</span> : <span className="shutter-inner" />}
                </button>
              ) : stream && roomRole === "guest" ? (
                <span className="guest-capture-status">Waiting for the host to capture</span>
              ) : (
                <button className="start-camera-button" type="button" onClick={() => void openCamera()} disabled={!roomRole || cameraOpening}>
                  <span aria-hidden="true">◎</span>
                  {cameraOpening ? "Waiting for permission…" : "Turn on camera"}
                </button>
              )}
              <button
                className="camera-toggle"
                type="button"
                onClick={stopCamera}
                disabled={!stream}
              >
                Turn off
              </button>
            </div>
            {roomRole === "host" && photos.length < PHOTO_LIMIT && (
              <div className="device-capture">
                <input
                  ref={devicePhotoInputRef}
                  type="file"
                  accept="image/*"
                  capture="user"
                  aria-label="Take a photo with your device camera or choose an image"
                  onChange={captureFromDevice}
                  hidden
                />
                <button
                  className="device-capture-button"
                  type="button"
                  onClick={() => devicePhotoInputRef.current?.click()}
                >
                  Use device camera or choose a photo
                </button>
                <small>If live camera access is blocked, try your device camera or photo picker.</small>
              </div>
            )}

            <section className="photo-section">
              <div className="photo-section-heading">
                <div>
                  <h2>{photos.length === PHOTO_LIMIT ? "Your photo strip" : "Four-frame photo strip"}</h2>
                  <p>{photos.length === PHOTO_LIMIT ? "A little memory, made by you." : `Take ${PHOTO_LIMIT - photos.length} more ${PHOTO_LIMIT - photos.length === 1 ? "photo" : "photos"} to make your strip.`}</p>
                </div>
                <span>{photos.length}/{PHOTO_LIMIT}</span>
              </div>
              <div className="capture-progress" aria-label={`${photos.length} of ${PHOTO_LIMIT} photos captured`}>
                {Array.from({ length: PHOTO_LIMIT }, (_, index) => (
                  <span className={index < photos.length ? "progress-filled" : ""} key={index} />
                ))}
              </div>
              <div className="capture-grid">
                {Array.from({ length: PHOTO_LIMIT }, (_, index) => {
                  const photo = photos[index];
                  return (
                    <div className={`capture-slot ${photo ? "capture-slot-filled" : ""}`} key={photo?.id ?? index}>
                      {photo ? (
                        <>
                          <img src={photo.url} alt={`Photo strip frame ${index + 1}`} />
                          <span className="capture-slot-number">0{index + 1}</span>
                          <button
                            className="capture-remove"
                            type="button"
                            onClick={() => removePhoto(photo)}
                            aria-label={`Remove photo ${index + 1}; later frames move up`}
                          >×</button>
                        </>
                      ) : (
                        <span className="capture-slot-placeholder">0{index + 1}</span>
                      )}
                    </div>
                  );
                })}
              </div>
              {photos.length === PHOTO_LIMIT && (
                <div className="strip-result">
                  <p className="strip-paper-caption"><span style={{ backgroundColor: stripPaper }} /> Photostrip background</p>
                  {stripPreviewUrl ? (
                    <>
                      <img className="generated-strip" src={stripPreviewUrl} alt={`Your ${selectedStripLayout.label.toLowerCase()} four-photo photostrip`} />
                      <p className="strip-size-label">{selectedStripLayout.label} · {stripDimensions.canvasWidth} × {stripDimensions.canvasHeight} px</p>
                      <button
                        className="edit-strip-button"
                        type="button"
                        onClick={() => {
                          setShowStripEditor(true);
                          showToast("Photostrip editor opened.");
                        }}
                      >
                        Customize photostrip
                      </button>
                      <button className="download-strip-button" type="button" onClick={downloadPhotostrip}>
                        <span aria-hidden="true">↓</span> Download photo strip
                      </button>
                    </>
                  ) : (
                    <p className="strip-generating" role={stripError ? "alert" : undefined}>
                      {stripError || "Putting your little strip together…"}
                    </p>
                  )}
                </div>
              )}
            </section>
          </section>
        </div>

        <footer className="page-footer">
          <span>OURSTRIP · MADE FOR THE GOOD STUFF</span>
          <span>Camera and photos stay between booth guests</span>
        </footer>
      </main>
        {showStripEditor && photos.length === PHOTO_LIMIT && (
          <div
            className="strip-editor-backdrop"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) {
                setShowStripEditor(false);
                showToast("Photostrip editor closed.");
              }
            }}
          >
            <section className="strip-editor-dialog" role="dialog" aria-modal="true" aria-labelledby="strip-editor-title">
              <header className="editor-header">
                <div>
                  <p className="eyebrow">FOUR FRAMES, ONE MEMORY</p>
                  <h2 id="strip-editor-title">Make it yours.</h2>
                </div>
                <button
                  className="editor-close"
                  type="button"
                  onClick={() => {
                    setShowStripEditor(false);
                    showToast("Photostrip editor closed.");
                  }}
                  aria-label="Close strip editor"
                >
                  ×
                </button>
              </header>
              <div className="editor-content">
                <div className="editor-controls">
                  <p className="editor-description">
                    {roomRole === "host"
                      ? boothMode === "duo"
                        ? "Choose the layout, label, and paper color. Your friend sees the changes too."
                        : "Choose a layout, label, and paper color for your photostrip."
                      : "The host is editing your shared photo strip. Changes appear here live."}
                  </p>
                  {roomRole === "host" && (
                    <>
                      <p className="editor-label">Pick a paper color</p>
                      <div className="paper-swatches">
                        {themes.map((preset) => (
                          <button
                            className={`paper-swatch ${stripPaper === preset.paper ? "paper-swatch-selected" : ""}`}
                            type="button"
                            key={preset.name}
                            style={{ "--paper-color": preset.paper } as CSSProperties}
                            aria-label={`${preset.name} photostrip paper`}
                            aria-pressed={stripPaper === preset.paper}
                            onClick={() => {
                              setStripPaper(preset.paper);
                              showToast(`${preset.name} photostrip paper selected.`);
                            }}
                          >
                            <span />
                            {preset.name}
                          </button>
                        ))}
                      </div>
                      <label className="paper-custom-picker">
                        <span>Custom paper color</span>
                        <input
                          type="color"
                          aria-label="Choose custom photostrip background"
                          value={stripPaper}
                          onChange={(event) => {
                            setStripPaper(event.target.value);
                            showToast("Custom photostrip paper color updated.");
                          }}
                        />
                      </label>

                      <p className="editor-label">Choose a {boothMode === "solo" ? "solo" : "couples"} pattern</p>
                      <div className="strip-pattern-options" role="group" aria-label="Choose photostrip pattern">
                        {availableStripPatterns.map((preset) => (
                          <button
                            className={`strip-pattern-option ${stripPattern === preset.pattern ? "strip-pattern-selected" : ""}`}
                            type="button"
                            key={preset.pattern}
                            aria-pressed={stripPattern === preset.pattern}
                            onClick={() => {
                              setStripPattern(preset.pattern);
                              showToast(`${preset.label} photostrip pattern selected.`);
                            }}
                          >
                            <span
                              className="strip-pattern-swatch"
                              style={{
                                backgroundColor: stripPaper,
                                backgroundImage: `url("${stripPatternImage(preset.pattern, stripAccent)}")`,
                              }}
                              aria-hidden="true"
                            />
                            {preset.label}
                          </button>
                        ))}
                      </div>
                      <label className="paper-custom-picker">
                        <span>Pattern &amp; strip accent color</span>
                        <input
                          type="color"
                          aria-label="Choose photostrip pattern and accent color"
                          value={stripAccent}
                          onChange={(event) => {
                            setStripAccent(event.target.value);
                            showToast("Photostrip pattern color updated.");
                          }}
                        />
                      </label>

                      <p className="editor-label">Choose a layout</p>
                      <div className="strip-layout-options" role="group" aria-label="Choose photostrip layout">
                        {stripLayouts.map((layout) => (
                          <button
                            className={`strip-layout-option ${stripLayout === layout.id ? "strip-layout-selected" : ""}`}
                            type="button"
                            key={layout.id}
                            aria-pressed={stripLayout === layout.id}
                            onClick={() => {
                              setStripLayout(layout.id);
                              showToast(`${layout.label} layout selected.`);
                            }}
                          >
                            <span className={`strip-layout-preview strip-layout-preview-${layout.id}`} aria-hidden="true">
                              {Array.from({ length: PHOTO_LIMIT }, (_, index) => <i key={index} />)}
                            </span>
                            <strong>{layout.label}</strong>
                            <small>{layout.description}</small>
                          </button>
                        ))}
                      </div>

                      <label className="strip-label-control">
                        <span>Photostrip label</span>
                        <select
                          aria-label="Choose built-in photostrip label"
                          value={stripLabel}
                          onChange={(event) => {
                            const preset = stripLabels.find((item) => item.id === event.target.value);
                            if (!preset) {
                              showToast("Choose a valid photostrip label.");
                              return;
                            }
                            setStripLabel(preset.id);
                            showToast(
                              preset.id === "custom"
                                ? "Add a custom title for your strip."
                                : `${preset.label} selected.`,
                            );
                          }}
                        >
                          {stripLabels.map((preset) => (
                            <option value={preset.id} key={preset.id}>{preset.label}</option>
                          ))}
                        </select>
                      </label>
                      {stripLabel === "custom" && (
                        <label className="strip-custom-label">
                          <span>Your custom title</span>
                          <input
                            type="text"
                            value={customStripLabel}
                            maxLength={40}
                            placeholder="A little moment to remember"
                            onChange={(event) => setCustomStripLabel(event.target.value)}
                            onBlur={() => showToast(customStripLabel.trim() ? "Custom photostrip label updated." : "Custom label cleared.")}
                          />
                        </label>
                      )}
                    </>
                  )}
                  {connectionStatus === "paired" && (
                    <p className="editor-shared-note"><span className="live-dot" /> Shared live with {members.find((member) => member.role !== roomRole)?.id ?? "your friend"}</p>
                  )}
                  <button
                    className="download-strip-button editor-download"
                    type="button"
                    onClick={downloadPhotostrip}
                    disabled={!stripPreviewUrl}
                  >
                    <span aria-hidden="true">↓</span> Download photo strip
                  </button>
                  <button
                    className="editor-done"
                    type="button"
                    onClick={() => {
                      setShowStripEditor(false);
                      showToast("Photostrip design saved.");
                    }}
                  >
                    Done editing
                  </button>
                  {stripError && <p className="strip-generating" role="alert">{stripError}</p>}
                </div>
                <div className="editor-preview">
                  <p className="strip-paper-caption">
                    <span style={{ backgroundColor: stripPaper }} />
                    {selectedStripLayout.label} · {selectedPhotoFormat.ratioLabel}
                  </p>
                  {stripPreviewUrl ? (
                    <img className="generated-strip" src={stripPreviewUrl} alt="Live preview of your four-photo strip" />
                  ) : (
                    <p className="strip-generating">Putting your little strip together…</p>
                  )}
                  <span className="editor-resolution">{stripDimensions.canvasWidth} × {stripDimensions.canvasHeight} PX · READY TO KEEP</span>
                </div>
              </div>
            </section>
          </div>
        )}
        {toastMessage && <div className="app-toast" role="status" aria-live="polite">{toastMessage}</div>}
    </div>
  );
}
