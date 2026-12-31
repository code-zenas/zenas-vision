import { useEffect, useMemo, useRef, useState } from "react";
import { PART_TYPES, PART_PROFILES, DEMO_SAMPLES } from "../../data/parts";
import { analyzeImage } from "../../utils/analyze";
import { drawDemoSample } from "../../utils/demoSample";
import { findParts, cropPart } from "../../utils/multiPart";
import { trackPart } from "../../utils/partTrack";
import "./inspection.scss";

const RESULT_TEXT = {
  pass: "PASS",
  review: "REVIEW",
  fail: "FAIL",
};

function beep(ok) {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = ok ? 880 : 330;
    gain.gain.value = 0.06;
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.16);
  } catch (e) {
    // sound is optional
  }
}

export default function Inspection({ history, settings, user, addRecord, toast, addDefect, defects = [] }) {
  const [partId, setPartId] = useState("m-series");
  const [lot, setLot] = useState("LOT-1042");
  const [workOrder, setWorkOrder] = useState("WO-5821");
  const [shift, setShift] = useState("2nd shift");
  const [side, setSide] = useState("Front side");
  const [expectedPins, setExpectedPins] = useState("");
  const [profileId, setProfileId] = useState("custom");
  const [signOff, setSignOff] = useState(false);
  const [autoCapture, setAutoCapture] = useState(false);
  const [lightWarning, setLightWarning] = useState("");
  const [golden, setGolden] = useState(() => {
    try {
      return localStorage.getItem("zv-golden") || "";
    } catch (e) {
      return "";
    }
  });
  const [goldenScore, setGoldenScore] = useState(null);
  const [defectMatch, setDefectMatch] = useState(null);
  const [cameras, setCameras] = useState([]);
  const [cameraId, setCameraId] = useState("");
  const [quality, setQuality] = useState("1080");
  const [cameraInfo, setCameraInfo] = useState("");
  const [multiMode, setMultiMode] = useState(false);
  const [multi, setMulti] = useState(null);
  const [selectedPart, setSelectedPart] = useState(0);
  const [cameraOn, setCameraOn] = useState(false);
  const [facing, setFacing] = useState("environment");
  const [imageUrl, setImageUrl] = useState("");
  const [imageSize, setImageSize] = useState({ w: 960, h: 600 });
  const [source, setSource] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState(null);
  const [disposition, setDisposition] = useState("");
  const [note, setNote] = useState("");
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [focusView, setFocusView] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [tracked, setTracked] = useState(null);

  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const canvasRef = useRef(null);
  const fileRef = useRef(null);

  const part = PART_TYPES.find((p) => p.id === partId);
  const profile = PART_PROFILES.find((p) => p.id === profileId);
  const checkOptions = { side, hardware: profile ? profile.hardware : false };

  const stats = useMemo(() => {
    const total = history.length;
    const pass = history.filter((h) => h.result === "pass").length;
    const review = history.filter((h) => h.result === "review").length;
    const fail = history.filter((h) => h.result === "fail").length;
    const fod = history.filter((h) => h.fod && h.fod !== "Clear").length;
    const confidence = total
      ? Math.round(history.reduce((s, h) => s + (h.confidence || 0), 0) / total)
      : 0;
    return {
      total,
      pass,
      review,
      fail,
      fod,
      confidence,
      passRate: total ? Math.round((pass / total) * 100) : 0,
    };
  }, [history]);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOn(false);
  };

  useEffect(() => stopCamera, []);

  const listCameras = async () => {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const video = devices.filter((d) => d.kind === "videoinput");
      setCameras(video);
      return video;
    } catch (e) {
      return [];
    }
  };

  const startCamera = async (mode = facing, deviceId = cameraId) => {
    setError("");
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setError("Camera is not available in this browser. Upload a photo or use a demo sample.");
      return;
    }
    try {
      stopCamera();
      const size =
        quality === "4k"
          ? { width: { ideal: 3840 }, height: { ideal: 2160 } }
          : quality === "720"
            ? { width: { ideal: 1280 }, height: { ideal: 720 } }
            : { width: { ideal: 1920 }, height: { ideal: 1080 } };
      const stream = await navigator.mediaDevices.getUserMedia({
        video: deviceId
          ? { deviceId: { exact: deviceId }, ...size }
          : { facingMode: mode, ...size },
        audio: false,
      });
      streamRef.current = stream;
      const track = stream.getVideoTracks()[0];
      if (track && track.applyConstraints) {
        track
          .applyConstraints({ advanced: [{ focusMode: "continuous" }] })
          .catch(() => {});
      }
      const trackSettings = track && track.getSettings ? track.getSettings() : {};
      setCameraInfo(
        trackSettings.width
          ? `${trackSettings.width} x ${trackSettings.height}`
          : ""
      );
      listCameras();
      setZoom(1);
      setCameraOn(true);
      setImageUrl("");
      setResult(null);
      setSaved(false);
      requestAnimationFrame(() => {
        if (videoRef.current) videoRef.current.srcObject = stream;
      });
    } catch (e) {
      setError(
        "Camera permission was blocked. Allow camera access in the browser, or upload a photo / use a demo sample."
      );
    }
  };

  const tapToFocus = (e) => {
    if (!cameraOn || !streamRef.current) return;
    const track = streamRef.current.getVideoTracks()[0];
    if (!track || !track.getCapabilities || !track.applyConstraints) return;
    const caps = track.getCapabilities();
    if (!caps.focusMode || !caps.pointsOfInterest) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const point = {
      x: (e.clientX - rect.left) / rect.width,
      y: (e.clientY - rect.top) / rect.height,
    };
    track
      .applyConstraints({
        advanced: [{ focusMode: "single-shot", pointsOfInterest: [point] }],
      })
      .then(() =>
        track.applyConstraints({ advanced: [{ focusMode: "continuous" }] })
      )
      .catch(() => {});
  };

  const setCaptured = (canvas, label) => {
    canvasRef.current = canvas;
    setImageUrl(canvas.toDataURL("image/jpeg", 0.92));
    setImageSize({ w: canvas.width, h: canvas.height });
    setSource(label);
    setMulti(null);
    setSelectedPart(0);
    setResult(null);
    setDisposition("");
    setSaved(false);
    setSignOff(false);
    setGoldenScore(null);
    setDefectMatch(null);
    setError("");
  };

  const capture = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const cropW = Math.round(video.videoWidth / zoom);
    const cropH = Math.round(video.videoHeight / zoom);
    const cropX = Math.round((video.videoWidth - cropW) / 2);
    const cropY = Math.round((video.videoHeight - cropH) / 2);
    const canvas = document.createElement("canvas");
    canvas.width = cropW;
    canvas.height = cropH;
    const ctx = canvas.getContext("2d");
    if (settings.mirrorCamera) {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);
    stopCamera();
    setCaptured(canvas, "Camera capture");
  };

  const upload = (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 1280 / img.width);
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(img.src);
      stopCamera();
      setCaptured(canvas, "Uploaded photo");
    };
    img.src = URL.createObjectURL(file);
    e.target.value = "";
  };

  const loadDemo = (kind, name) => {
    stopCamera();
    if (kind === "multiple") setMultiMode(true);
    setCaptured(drawDemoSample(kind), `Demo sample - ${name}`);
  };

  const runAnalysis = (canvas = canvasRef.current) => {
    if (!canvas) return;
    setAnalyzing(true);
    setResult(null);
    setMulti(null);
    setSaved(false);
    setFocusView(true);
    setTimeout(() => {
      // many parts in one photo: check each part on its own
      if (multiMode) {
        const boxes = findParts(canvas);
        if (boxes.length > 1) {
          const parts = boxes.map((box, i) => ({
            label: `Part ${i + 1}`,
            box,
            analysis: analyzeImage(cropPart(canvas, box), part, settings, expectedPins, checkOptions),
          }));
          setMulti(parts);
          setSelectedPart(0);
          setResult(parts[0].analysis);
          setDisposition(
            parts[0].analysis.result === "pass"
              ? "Accepted"
              : parts[0].analysis.result === "review"
                ? "Rework"
                : "Rejected"
          );
          setAnalyzing(false);
          if (settings.sound) {
            beep(parts.every((p) => p.analysis.result === "pass"));
          }
          toast(`${parts.length} parts found and checked.`);
          return;
        }
        toast("Only one part found - checked as single part.");
      }
      let found = analyzeImage(canvas, part, settings, expectedPins, checkOptions);
      // part is small in the frame: crop to the part and check again,
      // background is ignored from here
      const partBox = found.boxes.find((b) => b.kind === "part");
      if (false && partBox) {
        const padX = partBox.w * 0.3;
        const padY = partBox.h * 0.45;
        const x = Math.max(0, (partBox.x - padX) * canvas.width);
        const y = Math.max(0, (partBox.y - padY) * canvas.height);
        const w = Math.min(canvas.width - x, (partBox.w + padX * 2) * canvas.width);
        const h = Math.min(canvas.height - y, (partBox.h + padY * 2) * canvas.height);
        const cropped = document.createElement("canvas");
        cropped.width = Math.round(w);
        cropped.height = Math.round(h);
        cropped
          .getContext("2d")
          .drawImage(canvas, x, y, w, h, 0, 0, cropped.width, cropped.height);
        setCaptured(cropped, "Focused on part");
        found = analyzeImage(cropped, part, settings, expectedPins, checkOptions);
        toast("Focused on the part only - background ignored.");
      }
      setResult(found);
      matchDefects(canvasRef.current);
      setDisposition(
        found.result === "pass" ? "Accepted" : found.result === "review" ? "Rework" : "Rejected"
      );
      setAnalyzing(false);
      if (settings.sound) beep(found.result === "pass");
    }, 1100);
  };

  const cropToPart = () => {
    if (!result || !canvasRef.current) return;
    const box = result.boxes.find((b) => b.kind === "part");
    if (!box) return;
    const src = canvasRef.current;
    const padX = box.w * 0.1;
    const padY = box.h * 0.1;
    const x = Math.max(0, (box.x - padX) * src.width);
    const y = Math.max(0, (box.y - padY) * src.height);
    const w = Math.min(src.width - x, (box.w + padX * 2) * src.width);
    const h = Math.min(src.height - y, (box.h + padY * 2) * src.height);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(w);
    canvas.height = Math.round(h);
    canvas.getContext("2d").drawImage(src, x, y, w, h, 0, 0, canvas.width, canvas.height);
    setCaptured(canvas, "Cropped to part");
    runAnalysis(canvas);
  };

  const saveRecord = () => {
    if (!result || saved) return;
    if (!signOff) {
      toast("Tick operator sign-off first - you checked this part yourself.");
      return;
    }
    if (multi) {
      multi.forEach((p) => {
        addRecord({
          id: `insp-${Date.now()}-${p.label}`,
          time: new Date().toISOString(),
          part: `${part.name} - ${p.label} of ${multi.length}`,
          result: p.analysis.result,
          epoxy: p.analysis.epoxyLevel,
          fod: p.analysis.fodCount ? `Detected (${p.analysis.fodCount})` : "Clear",
          confidence: p.analysis.confidence,
          lot,
          workOrder,
          shift,
          operator: user,
          disposition:
            p.analysis.result === "pass"
              ? "Accepted"
              : p.analysis.result === "review"
                ? "Rework"
                : "Rejected",
          side,
          contacts: p.analysis.contacts ? p.analysis.contacts.length : 0,
          shell: p.analysis.shell
            ? `${p.analysis.shell.left} / ${p.analysis.shell.right}`
            : "",
          note,
          signOff: user,
          profile: profile ? profile.name : "",
          sample: false,
          thumb: "",
        });
      });
      setSaved(true);
      toast(`${multi.length} part records saved to history.`);
      return;
    }
    let thumb = "";
    if (canvasRef.current) {
      const t = document.createElement("canvas");
      t.width = 260;
      t.height = Math.round((canvasRef.current.height / canvasRef.current.width) * 260);
      t.getContext("2d").drawImage(canvasRef.current, 0, 0, t.width, t.height);
      thumb = t.toDataURL("image/jpeg", 0.72);
    }
    addRecord({
      id: `insp-${Date.now()}`,
      time: new Date().toISOString(),
      part: part.name,
      result: result.result,
      epoxy: result.epoxyLevel,
      fod: result.fodCount ? `Detected (${result.fodCount})` : "Clear",
      confidence: result.confidence,
      lot,
      workOrder,
      shift,
      operator: user,
      disposition,
      side,
      contacts: result.contacts ? result.contacts.length : 0,
      shell: result.shell ? `${result.shell.left} / ${result.shell.right}` : "",
      note,
      signOff: user,
      profile: profile ? profile.name : "",
      sample: false,
      thumb,
    });
    setSaved(true);
    toast("Inspection saved to history.");
  };

  const nextPart = () => {
    setImageUrl("");
    setMulti(null);
    setSelectedPart(0);
    setResult(null);
    setDisposition("");
    setNote("");
    setSaved(false);
    setSource("");
    canvasRef.current = null;
  };

  // golden sample: keep one good part photo to compare against
  const saveGolden = () => {
    if (!canvasRef.current) return;
    const t = document.createElement("canvas");
    t.width = 360;
    t.height = Math.round((canvasRef.current.height / canvasRef.current.width) * 360);
    t.getContext("2d").drawImage(canvasRef.current, 0, 0, t.width, t.height);
    const url = t.toDataURL("image/jpeg", 0.8);
    try {
      localStorage.setItem("zv-golden", url);
    } catch (e) {
      // storage full, keep it for this session only
    }
    setGolden(url);
    toast("Saved as golden sample.");
  };

  const compareGolden = () => {
    if (!golden || !canvasRef.current) return;
    const img = new Image();
    img.onload = () => {
      const size = 64;
      const sample = (source) => {
        const c = document.createElement("canvas");
        c.width = size;
        c.height = size;
        const ctx = c.getContext("2d", { willReadFrequently: true });
        ctx.drawImage(source, 0, 0, size, size);
        return ctx.getImageData(0, 0, size, size).data;
      };
      const a = sample(img);
      const b = sample(canvasRef.current);
      let diff = 0;
      for (let i = 0; i < a.length; i += 4) {
        diff +=
          Math.abs(a[i] - b[i]) +
          Math.abs(a[i + 1] - b[i + 1]) +
          Math.abs(a[i + 2] - b[i + 2]);
      }
      const score = Math.max(0, Math.round(100 - diff / (size * size * 3 * 2.55)));
      setGoldenScore(score);
      toast(`Golden sample match: ${score}%`);
    };
    img.src = golden;
  };

  // save this photo to the defect library with its result as the label
  const saveDefect = () => {
    if (!result || !canvasRef.current || !addDefect) return;
    const t = document.createElement("canvas");
    t.width = 420;
    t.height = Math.round((canvasRef.current.height / canvasRef.current.width) * 420);
    t.getContext("2d").drawImage(canvasRef.current, 0, 0, t.width, t.height);
    const bad = result.checks
      .filter((c) => c.status !== "pass")
      .map((c) => c.name)
      .join(", ");
    addDefect({
      id: `defect-${Date.now()}`,
      time: new Date().toISOString(),
      label: bad || RESULT_TEXT[result.result],
      result: result.result,
      part: part.name,
      profile: profile ? profile.name : "",
      lot,
      side,
      thumb: t.toDataURL("image/jpeg", 0.78),
    });
    toast("Saved to defect library.");
  };

  // compare this photo with saved defect photos.
  // close match to a known defect is a warning for the operator.
  const matchDefects = (canvas) => {
    if (!defects.length || !canvas) return;
    const size = 48;
    const sample = (source) => {
      const c = document.createElement("canvas");
      c.width = size;
      c.height = size;
      const ctx = c.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(source, 0, 0, size, size);
      return ctx.getImageData(0, 0, size, size).data;
    };
    const mine = sample(canvas);
    let checked = 0;
    let best = null;
    defects.slice(0, 24).forEach((d) => {
      const img = new Image();
      img.onload = () => {
        const other = sample(img);
        let diff = 0;
        for (let i = 0; i < mine.length; i += 4) {
          diff +=
            Math.abs(mine[i] - other[i]) +
            Math.abs(mine[i + 1] - other[i + 1]) +
            Math.abs(mine[i + 2] - other[i + 2]);
        }
        const score = Math.max(
          0,
          Math.round(100 - diff / (size * size * 3 * 2.55))
        );
        if (!best || score > best.score) best = { score, label: d.label };
        checked++;
        if (checked >= Math.min(24, defects.length) && best && best.score >= 62) {
          setDefectMatch(best);
        }
      };
      img.src = d.thumb;
    });
  };

  // live camera watch: light warning and auto capture when steady
  useEffect(() => {
    if (!cameraOn) {
      setLightWarning("");
      setTracked(null);
      return undefined;
    }
    let lastFrame = null;
    let steadyCount = 0;
    let smoothBox = null;
    let lostCount = 0;
    const timer = setInterval(() => {
      const video = videoRef.current;
      if (!video || !video.videoWidth) return;

      // step 1: detect and track the part, like face tracking.
      // counting and defect checks only run after capture.
      const found = trackPart(video, expectedPins);
      if (found) {
        lostCount = 0;
        if (smoothBox) {
          const mix = (a, b) => a + (b - a) * 0.45;
          smoothBox = {
            x: mix(smoothBox.x, found.box.x),
            y: mix(smoothBox.y, found.box.y),
            w: mix(smoothBox.w, found.box.w),
            h: mix(smoothBox.h, found.box.h),
          };
        } else {
          smoothBox = found.box;
        }
        setTracked({ ...found, box: smoothBox });
      } else {
        lostCount++;
        if (lostCount >= 3) {
          smoothBox = null;
          setTracked(null);
        }
      }
      const c = document.createElement("canvas");
      c.width = 64;
      c.height = 40;
      const ctx = c.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(video, 0, 0, 64, 40);
      const data = ctx.getImageData(0, 0, 64, 40).data;
      let bright = 0;
      const frame = [];
      for (let i = 0; i < data.length; i += 16) {
        const gray = (data[i] + data[i + 1] + data[i + 2]) / 3;
        bright += gray;
        frame.push(gray);
      }
      bright /= frame.length;
      setLightWarning(
        bright < 45
          ? "Low light - add light before capture."
          : bright > 215
            ? "Too bright / glare - change the angle."
            : ""
      );
      if (autoCapture && lastFrame) {
        let diff = 0;
        frame.forEach((v, i) => {
          diff += Math.abs(v - lastFrame[i]);
        });
        diff /= frame.length;
        steadyCount = diff < 2.2 && bright >= 45 ? steadyCount + 1 : 0;
        if (steadyCount >= 3) {
          steadyCount = 0;
          capture();
          setTimeout(() => runAnalysis(), 350);
        }
      }
      lastFrame = frame;
    }, 600);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cameraOn, autoCapture, zoom, expectedPins]);

  const step = result ? 4 : imageUrl ? 3 : cameraOn ? 2 : 1;
  const partBox = result ? result.boxes.find((b) => b.kind === "part") : null;
  // track box must follow the same mirror and zoom as the video
  const trackX = (x, w = 0) => {
    const shown = settings.mirrorCamera ? 1 - x - w : x;
    return 0.5 + (shown - 0.5) * zoom;
  };
  const trackY = (y) => 0.5 + (y - 0.5) * zoom;
  const donut = (value, color, offset) => {
    const total = Math.max(1, stats.total);
    const len = (value / total) * 251.2;
    return (
      <circle
        cx="50" cy="50" r="40" fill="none" stroke={color} strokeWidth="13"
        strokeDasharray={`${len} 251.2`} strokeDashoffset={-offset}
        transform="rotate(-90 50 50)"
      />
    );
  };
  const passLen = (stats.pass / Math.max(1, stats.total)) * 251.2;
  const reviewLen = (stats.review / Math.max(1, stats.total)) * 251.2;

  return (
    <div className="inspection">
      <div className="page-head">
        <div>
          <p className="kicker">Station 01 - Final vision</p>
          <h1>Inspection</h1>
          <p className="sub">
            Capture the part, run the checks, then accept, rework or reject.
            The system assists - the operator makes the final call.
          </p>
        </div>
        <span className="pill info">{shift} - {user}</span>
      </div>

      <section className="kpis">
        <div className="kpi">
          <span>Inspected</span>
          <strong>{stats.total}</strong>
          <small>records on this device</small>
        </div>
        <div className="kpi">
          <span>Pass rate</span>
          <strong>{stats.passRate}%</strong>
          <small>{stats.pass} passed</small>
        </div>
        <div className="kpi">
          <span>Review / fail</span>
          <strong>{stats.review + stats.fail}</strong>
          <small>{stats.review} review - {stats.fail} fail</small>
        </div>
        <div className="kpi">
          <span>FOD alerts</span>
          <strong>{stats.fod}</strong>
          <small>foreign object debris</small>
        </div>
        <div className="kpi donut-card">
          <svg viewBox="0 0 100 100" className="donut" aria-label="Result mix">
            <circle cx="50" cy="50" r="40" fill="none" stroke="rgba(125,190,255,0.14)" strokeWidth="13" />
            {donut(stats.pass, "#7fb069", 0)}
            {donut(stats.review, "#e0a458", passLen)}
            {donut(stats.fail, "#d96c5f", passLen + reviewLen)}
          </svg>
          <div>
            <span>Result mix</span>
            <small>Avg confidence {stats.confidence}%</small>
          </div>
        </div>
      </section>

      <ol className="steps">
        {["Detect part", "Capture image", "Count + checks", "Disposition"].map((name, i) => (
          <li key={name} className={step === i + 1 ? "active" : step > i + 1 ? "done" : ""}>
            <span>{i + 1}</span> {name}
          </li>
        ))}
      </ol>

      <div className="work-grid">
        <section className="panel camera-panel">
          <div className="panel-head">
            <h2>Camera</h2>
            <span className={`pill ${cameraOn ? "pass" : imageUrl ? "info" : ""}`}>
              {cameraOn ? "Live" : imageUrl ? source : "Ready"}
            </span>
          </div>

          <div
            className="viewport"
            onClick={tapToFocus}
            style={{ aspectRatio: imageUrl ? `${imageSize.w} / ${imageSize.h}` : "16 / 10" }}
          >
            {cameraOn && (
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                style={{
                  transform: `${settings.mirrorCamera ? "scaleX(-1) " : ""}scale(${zoom})`,
                }}
              />
            )}
            {!cameraOn && imageUrl && <img src={imageUrl} alt="Captured part" />}
            {!cameraOn && !imageUrl && (
              <div className="viewport-empty">
                <div className="reticle" />
                <strong>Place the part in the centre of the frame</strong>
                <span>Good light, straight angle, whole part visible.</span>
              </div>
            )}

            {cameraOn && !tracked && (
              <span className="live-focus">
                <em>Searching for part - show the connector face</em>
              </span>
            )}
            {cameraOn && tracked && (
              <>
                <span
                  className="track-box"
                  style={{
                    left: `${trackX(tracked.box.x, tracked.box.w) * 100}%`,
                    top: `${trackY(tracked.box.y) * 100}%`,
                    width: `${tracked.box.w * zoom * 100}%`,
                    height: `${tracked.box.h * zoom * 100}%`,
                  }}
                >
                  <em>
                    Part tracked - {tracked.count} contacts seen
                  </em>
                </span>
                {tracked.dots.map((dot, i) => (
                  <span
                    key={i}
                    className="track-dot"
                    style={{
                      left: `${trackX(dot.x) * 100}%`,
                      top: `${trackY(dot.y) * 100}%`,
                    }}
                  />
                ))}
              </>
            )}
            {result && !multi && focusView && partBox && (
              <span
                className="part-focus"
                style={{
                  left: `${partBox.x * 100}%`,
                  top: `${partBox.y * 100}%`,
                  width: `${partBox.w * 100}%`,
                  height: `${partBox.h * 100}%`,
                }}
              />
            )}

            <span className="corner tl" /><span className="corner tr" />
            <span className="corner bl" /><span className="corner br" />
            {analyzing && <span className="scanline" />}

            {multi &&
              multi.map((p, i) => (
                <span
                  key={p.label}
                  className={`multi-box ${p.analysis.result} ${
                    i === selectedPart ? "selected" : ""
                  }`}
                  style={{
                    left: `${p.box.x * 100}%`,
                    top: `${p.box.y * 100}%`,
                    width: `${p.box.w * 100}%`,
                    height: `${p.box.h * 100}%`,
                  }}
                >
                  <em>
                    {p.label} - {RESULT_TEXT[p.analysis.result]}
                  </em>
                </span>
              ))}

            {result &&
              result.contacts &&
              result.contacts.map((contact, i) => (
                <span
                  key={i}
                  className={`contact-marker ${contact.kind}`}
                  style={{
                    left: `${
                      (multi
                        ? multi[selectedPart].box.x +
                          contact.x * multi[selectedPart].box.w
                        : contact.x) * 100
                    }%`,
                    top: `${
                      (multi
                        ? multi[selectedPart].box.y +
                          contact.y * multi[selectedPart].box.h
                        : contact.y) * 100
                    }%`,
                  }}
                  title={`${contact.kind === "pin" ? "Pin" : "Socket"} contact - ${contact.zone}`}
                />
              ))}

            {result &&
              !multi &&
              result.boxes.map((box, i) => (
                <span
                  key={i}
                  className={`detect-box ${box.kind}`}
                  style={{
                    left: `${box.x * 100}%`,
                    top: `${box.y * 100}%`,
                    width: `${box.w * 100}%`,
                    height: `${box.h * 100}%`,
                  }}
                >
                  <em>{box.label}</em>
                </span>
              ))}
          </div>

          {cameraOn && (
            <div className="zoom-row">
              <span>Zoom</span>
              <input
                type="range"
                min="1"
                max="2.5"
                step="0.1"
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
              />
              <output>{zoom.toFixed(1)}x</output>
            </div>
          )}

          {cameraOn && lightWarning && (
            <p className="camera-error">{lightWarning}</p>
          )}
          {cameraOn && (
            <label className="auto-row">
              <input
                type="checkbox"
                checked={autoCapture}
                onChange={(e) => setAutoCapture(e.target.checked)}
              />
              Auto-capture when the part is steady, then run checks
            </label>
          )}
          {error && <p className="camera-error">{error}</p>}

          <div className="camera-setup">
            <label className="field">
              <span>Camera</span>
              <select
                value={cameraId}
                onChange={(e) => {
                  setCameraId(e.target.value);
                  if (cameraOn) startCamera(facing, e.target.value);
                }}
                onFocus={listCameras}
              >
                <option value="">Built-in camera</option>
                {cameras.map((cam, i) => (
                  <option key={cam.deviceId} value={cam.deviceId}>
                    {cam.label || `Camera ${i + 1}`}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Quality</span>
              <select
                value={quality}
                onChange={(e) => {
                  setQuality(e.target.value);
                  if (cameraOn) setTimeout(() => startCamera(), 50);
                }}
              >
                <option value="720">720p - fast</option>
                <option value="1080">1080p - normal</option>
                <option value="4k">4K - best detail</option>
              </select>
            </label>
            <button className="btn small" onClick={listCameras}>
              Refresh cameras
            </button>
            {cameraOn && cameraInfo && (
              <span className="camera-info">Live at {cameraInfo}</span>
            )}
          </div>
          <p className="camera-note">
            External USB camera: plug it in, tap Refresh cameras, then pick
            it from the list. Industrial USB cameras that work as a webcam
            (UVC) work here. GigE / USB3 machine-vision cameras need their
            own software bridge first - the browser cannot open them direct.
          </p>

          <div className="camera-actions">
            {!cameraOn ? (
              <button className="btn primary" onClick={() => startCamera()}>
                Open camera
              </button>
            ) : (
              <>
                <button className="btn primary" onClick={capture}>Capture photo</button>
                <button
                  className="btn"
                  onClick={() => {
                    const next = facing === "environment" ? "user" : "environment";
                    setFacing(next);
                    startCamera(next);
                  }}
                >
                  Switch camera
                </button>
                <button className="btn" onClick={stopCamera}>Close</button>
              </>
            )}
            <button className="btn" onClick={() => fileRef.current.click()}>
              Upload photo
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              hidden
              onChange={upload}
            />
            <button
              className="btn primary"
              disabled={!imageUrl || analyzing}
              onClick={() => runAnalysis()}
            >
              {analyzing ? "Checking..." : "Run inspection"}
            </button>
          </div>

          {result && (
            <div className="focus-actions">
              <button className="btn small" onClick={() => setFocusView(!focusView)}>
                Focus view: {focusView ? "On" : "Off"}
              </button>
              {!multi && (
                <button className="btn small" onClick={cropToPart}>
                  Crop to part and re-check
                </button>
              )}
              <span>
                {focusView
                  ? "Background is darkened so the part stands out."
                  : "Focus view is off - full image shown."}
              </span>
            </div>
          )}

          {result && result.contacts && result.contacts.length > 0 && (
            <div className="marker-legend">
              <span><i className="dot pin" /> Pin contact</span>
              <span><i className="dot socket" /> Socket contact</span>
              <span><i className="box-swatch part" /> Part area</span>
              <span><i className="box-swatch fod" /> FOD / debris</span>
            </div>
          )}

          {imageUrl && (
            <div className="golden-row">
              {golden && <img src={golden} alt="Golden sample" />}
              <div>
                <strong>Golden sample</strong>
                <span>
                  {golden
                    ? goldenScore !== null
                      ? `This photo matches the golden sample ${goldenScore}%.`
                      : "Compare this photo with your saved good part."
                    : "Save a known good part photo to compare against."}
                </span>
              </div>
              <button className="btn small" onClick={saveGolden}>
                Save as golden
              </button>
              {golden && (
                <button className="btn small" onClick={compareGolden}>
                  Compare
                </button>
              )}
            </div>
          )}

          <div className="demo-row">
            <span>No part in hand? Try a demo sample:</span>
            {DEMO_SAMPLES.map((s) => (
              <button key={s.id} className="btn small" onClick={() => loadDemo(s.id, s.name)}>
                {s.name}
              </button>
            ))}
          </div>
        </section>

        <div className="side-column">
          <section className="panel">
            <div className="panel-head"><h2>Job setup</h2></div>
            <div className="form-grid">
              <label className="field full">
                <span>Part type</span>
                <select value={partId} onChange={(e) => setPartId(e.target.value)}>
                  {PART_TYPES.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </label>
              <p className="part-detail">{part.detail}</p>
              <label className="field full">
                <span>Part profile</span>
                <select
                  value={profileId}
                  onChange={(e) => {
                    const next = PART_PROFILES.find((x) => x.id === e.target.value);
                    setProfileId(e.target.value);
                    if (next && next.pins) setExpectedPins(String(next.pins));
                    if (next && next.id !== "custom") setPartId("m-series");
                  }}
                >
                  {PART_PROFILES.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Lot</span>
                <input value={lot} onChange={(e) => setLot(e.target.value)} />
              </label>
              <label className="field">
                <span>Work order</span>
                <input value={workOrder} onChange={(e) => setWorkOrder(e.target.value)} />
              </label>
              <label className="field">
                <span>Part side</span>
                <select value={side} onChange={(e) => setSide(e.target.value)}>
                  <option>Front side</option>
                  <option>Back side</option>
                </select>
              </label>
              <label className="field">
                <span>Expected pins</span>
                <input
                  type="number"
                  min="0"
                  max="200"
                  value={expectedPins}
                  onChange={(e) => setExpectedPins(e.target.value)}
                  placeholder="Optional"
                />
              </label>
              <label className="multi-toggle full">
                <div>
                  <strong>Multiple parts in one photo</strong>
                  <span>Find and check every part at once. Keep parts separated, not touching.</span>
                </div>
                <input
                  type="checkbox"
                  checked={multiMode}
                  onChange={(e) => setMultiMode(e.target.checked)}
                />
              </label>
              <label className="field full">
                <span>Shift</span>
                <select value={shift} onChange={(e) => setShift(e.target.value)}>
                  <option>1st shift</option>
                  <option>2nd shift</option>
                  <option>3rd shift</option>
                </select>
              </label>
            </div>
          </section>

          <section className="panel result-panel">
            <div className="panel-head">
              <h2>Result</h2>
              {result && (
                <span className={`pill ${result.result}`}>
                  {RESULT_TEXT[result.result]} - {result.confidence}%
                </span>
              )}
            </div>

            {!result && !analyzing && (
              <p className="empty-text">
                Capture a part and run the inspection. Epoxy level, FOD,
                pin alignment and socket seating will show here.
              </p>
            )}
            {analyzing && <p className="empty-text">Checking the image...</p>}

            {result && (
              <>
                {multi && (
                  <div className="multi-summary">
                    <span className="multi-summary-title">
                      {multi.length} parts checked - tap one to see its checks
                    </span>
                    <div className="multi-chips">
                      {multi.map((p, i) => (
                        <button
                          key={p.label}
                          className={`multi-chip ${p.analysis.result} ${
                            i === selectedPart ? "selected" : ""
                          }`}
                          onClick={() => {
                            setSelectedPart(i);
                            setResult(p.analysis);
                          }}
                        >
                          {p.label}
                          <strong>{RESULT_TEXT[p.analysis.result]}</strong>
                          <small>
                            Epoxy {p.analysis.epoxyLevel} -{" "}
                            {p.analysis.contacts ? p.analysis.contacts.length : 0} contacts
                          </small>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {result.noPart ? (
                  <div className="message-box bad">
                    <strong>No part detected in this photo.</strong>
                    <span>
                      Frame the connector face in good light, fill more of
                      the frame, and retake.
                    </span>
                  </div>
                ) : (
                  <div className="message-box">
                    <strong>
                      {result.contacts ? result.contacts.length : 0} contacts
                      found
                      {expectedPins
                        ? ` of ${expectedPins} expected`
                        : ""}
                      .
                    </strong>
                    <span>
                      {result.epoxyLevel === "Not visible"
                        ? "No epoxy detected in this photo. "
                        : `Epoxy: ${result.epoxyLevel}. `}
                      {result.layoutOk === false
                        ? "Contacts are not aligned properly - check for bent or missing contact. "
                        : result.layoutOk
                          ? "Contacts aligned in two even rows. "
                          : ""}
                      {result.shell &&
                      (result.shell.left === "Clean" &&
                        result.shell.right === "Clean")
                        ? "Shell looks clean."
                        : `Shell: left ${result.shell ? result.shell.left : "-"}, right ${result.shell ? result.shell.right : "-"} - check cleanliness.`}
                    </span>
                  </div>
                )}

                <div className={`verdict ${result.result}`}>
                  <strong>{RESULT_TEXT[result.result]}</strong>
                  <span>
                    {result.result === "pass" &&
                      "All checks passed. Part is ready for the next step."}
                    {result.result === "review" &&
                      "One or more checks need a closer look before release."}
                    {result.result === "fail" &&
                      "A check failed. Do not release this part as-is."}
                  </span>
                </div>

                <div className="quick-facts">
                  <div><span>Epoxy</span><strong>{result.epoxyLevel}</strong></div>
                  <div>
                    <span>FOD</span>
                    <strong>{result.fodCount ? `Detected (${result.fodCount})` : "Clear"}</strong>
                  </div>
                  <div>
                    <span>Contacts</span>
                    <strong>
                      {result.contacts ? result.contacts.length : 0}
                      {expectedPins ? ` of ${expectedPins}` : ""}
                    </strong>
                  </div>
                  <div>
                    <span>Shell L / R</span>
                    <strong>
                      {result.shell ? `${result.shell.left} / ${result.shell.right}` : "-"}
                    </strong>
                  </div>
                  <div><span>Confidence</span><strong>{result.confidence}%</strong></div>
                  <div><span>Sharpness</span><strong>{result.metrics.sharpness}%</strong></div>
                  <div><span>Gold found</span><strong>{result.metrics.goldCluster} cluster / {result.metrics.contactsBeforeLayout} kept</strong></div>
                </div>

                {result.contacts && result.contacts.length > 0 && (
                  <div className="contact-list">
                    <span className="contact-list-title">
                      Contact positions ({side.toLowerCase()})
                    </span>
                    <div className="contact-chips">
                      {result.contacts.map((contact, i) => (
                        <span key={i} className="contact-chip">
                          <i className={`dot ${contact.kind}`} />
                          {contact.zone}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <label className="field">
                  <span>Operator note</span>
                  <textarea
                    rows="2"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Optional note for this record"
                  />
                </label>

                <div className="disposition">
                  <button
                    className={`btn good ${disposition === "Accepted" ? "selected" : ""}`}
                    onClick={() => setDisposition("Accepted")}
                  >
                    Accept
                  </button>
                  <button
                    className={`btn warn ${disposition === "Rework" ? "selected" : ""}`}
                    onClick={() => setDisposition("Rework")}
                  >
                    Rework
                  </button>
                  <button
                    className={`btn bad ${disposition === "Rejected" ? "selected" : ""}`}
                    onClick={() => setDisposition("Rejected")}
                  >
                    Reject
                  </button>
                </div>

                <button
                  className="btn flip-btn"
                  onClick={() => {
                    setSide(side === "Front side" ? "Back side" : "Front side");
                    nextPart();
                    toast("Flip the part over and capture the other side.");
                  }}
                >
                  Flip part - check {side === "Front side" ? "back" : "front"} side
                </button>

                {defectMatch && (
                  <p className="defect-match">
                    Looks {defectMatch.score}% like a saved defect:{" "}
                    {defectMatch.label}. Check this area carefully.
                  </p>
                )}

                <label className="signoff-row">
                  <input
                    type="checkbox"
                    checked={signOff}
                    onChange={(e) => setSignOff(e.target.checked)}
                  />
                  Operator sign-off - I checked this part myself ({user})
                </label>

                <div className="save-row">
                  <button className="btn primary" disabled={saved} onClick={saveRecord}>
                    {saved ? "Saved" : "Save record"}
                  </button>
                  <button className="btn" onClick={nextPart}>Next part</button>
                </div>
                {result.result !== "pass" && (
                  <button className="btn flip-btn" onClick={saveDefect}>
                    Save photo to defect library
                  </button>
                )}
              </>
            )}
          </section>
        </div>
      </div>

      {result && (
        <section className="checks">
          {result.checks.map((check) => (
            <article key={check.id} className={`check-card ${check.status}`}>
              <div className="check-top">
                <h3>{check.name}</h3>
                <span className={`pill ${check.status}`}>
                  {check.status === "pass" ? "Pass" : check.status === "review" ? "Review" : "Fail"}
                </span>
              </div>
              <p>{check.detail}</p>
              <div className="confidence">
                <span style={{ width: `${check.confidence}%` }} />
              </div>
              <small>{check.confidence}% confidence</small>
            </article>
          ))}
        </section>
      )}
    </div>
  );
}
