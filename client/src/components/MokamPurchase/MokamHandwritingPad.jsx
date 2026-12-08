import React, { useEffect, useRef, useState } from "react";
import { createWorker } from "tesseract.js";
import { Eraser, ScanText, Loader2 } from "lucide-react";
import toast from "react-hot-toast";

export default function MokamHandwritingPad({ onApply }) {
  const canvasRef = useRef(null);
  const drawingRef = useRef(false);
  const workerRef = useRef(null);

  const [recognizing, setRecognizing] = useState(false);
  const [recognizedText, setRecognizedText] = useState("");
  const [language, setLanguage] = useState("ben+eng");

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const context = canvas.getContext("2d");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.lineWidth = 4;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.strokeStyle = "#172554";
  }, []);

  function getPosition(event) {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();

    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  function startDrawing(event) {
    const canvas = canvasRef.current;
    if (!canvas) return;

    event.preventDefault();
    canvas.setPointerCapture(event.pointerId);

    const context = canvas.getContext("2d");
    const position = getPosition(event);

    drawingRef.current = true;
    context.beginPath();
    context.moveTo(position.x, position.y);
  }

  function draw(event) {
    if (!drawingRef.current) return;

    event.preventDefault();

    const context = canvasRef.current.getContext("2d");
    const position = getPosition(event);

    context.lineTo(position.x, position.y);
    context.stroke();
  }

  function stopDrawing() {
    drawingRef.current = false;
  }

  function clearPad() {
    const canvas = canvasRef.current;
    const context = canvas.getContext("2d");

    context.clearRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);

    setRecognizedText("");
  }

  async function recognizeWriting() {
    const canvas = canvasRef.current;
    if (!canvas) return;

    try {
      setRecognizing(true);

      if (!workerRef.current) {
        workerRef.current = await createWorker(language);
      }

      const result = await workerRef.current.recognize(canvas);
      const text = result.data.text.trim();

      setRecognizedText(text);

      if (!text) {
        toast.error("লেখা শনাক্ত করা যায়নি। আরেকটু পরিষ্কার করে লিখুন।");
      } else {
        toast.success("লেখা শনাক্ত হয়েছে। ফলাফল যাচাই করুন।");
      }
    } catch (error) {
      console.error("OCR error:", error);
      toast.error("OCR চালানো যায়নি। ইন্টারনেট সংযোগ পরীক্ষা করুন।");
    } finally {
      setRecognizing(false);
    }
  }

  useEffect(() => {
    return () => {
      if (workerRef.current) {
        workerRef.current.terminate();
        workerRef.current = null;
      }
    };
  }, []);

  return (
    <div
      style={{
        border: "1px solid #fed7aa",
        borderRadius: 12,
        padding: 14,
        background: "#fffaf5",
        marginBottom: 16,
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 10,
          marginBottom: 10,
        }}
      >
        <strong style={{ color: "#172554" }}>
          হাতে লিখুন
        </strong>

        <select
          value={language}
          onChange={(event) => {
            setLanguage(event.target.value);
            if (workerRef.current) {
              workerRef.current.terminate();
              workerRef.current = null;
            }
          }}
          disabled={recognizing}
          style={{
            padding: 8,
            border: "1px solid #cbd5e1",
            borderRadius: 7,
            background: "#fff",
          }}
        >
          <option value="ben+eng">বাংলা + English</option>
          <option value="eng">English</option>
          <option value="ben">বাংলা</option>
        </select>
      </div>

      <p style={{ color: "#64748b", fontSize: 12, margin: "0 0 10px" }}>
        নিচের সাদা জায়গায় আঙুল দিয়ে লিখুন। লেখা পরিষ্কার ও বড় রাখুন।
      </p>

      <canvas
        ref={canvasRef}
        width={1000}
        height={360}
        onPointerDown={startDrawing}
        onPointerMove={draw}
        onPointerUp={stopDrawing}
        onPointerCancel={stopDrawing}
        onPointerLeave={stopDrawing}
        style={{
          display: "block",
          width: "100%",
          height: 230,
          background: "#fff",
          border: "1px solid #cbd5e1",
          borderRadius: 9,
          touchAction: "none",
          cursor: "crosshair",
        }}
      />

      <div
        style={{
          display: "flex",
          gap: 8,
          flexWrap: "wrap",
          marginTop: 10,
        }}
      >
        <button
          type="button"
          onClick={clearPad}
          disabled={recognizing}
          style={{
            padding: "10px 13px",
            border: "1px solid #cbd5e1",
            borderRadius: 8,
            background: "#fff",
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          <Eraser size={16} />
          মুছুন
        </button>

        <button
          type="button"
          onClick={recognizeWriting}
          disabled={recognizing}
          style={{
            padding: "10px 13px",
            border: 0,
            borderRadius: 8,
            background: "#172554",
            color: "#fff",
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          {recognizing ? (
            <Loader2 size={16} />
          ) : (
            <ScanText size={16} />
          )}
          {recognizing ? "লেখা পড়া হচ্ছে..." : "লেখা চিনুন (OCR)"}
        </button>
      </div>

      {recognizedText !== "" && (
        <div style={{ marginTop: 14 }}>
          <label
            style={{
              display: "block",
              fontSize: 13,
              fontWeight: 600,
              marginBottom: 6,
              color: "#334155",
            }}
          >
            OCR ফলাফল — ভুল থাকলে সংশোধন করুন
          </label>

          <textarea
            value={recognizedText}
            onChange={(event) => setRecognizedText(event.target.value)}
            rows={6}
            style={{
              width: "100%",
              boxSizing: "border-box",
              padding: 11,
              border: "1px solid #cbd5e1",
              borderRadius: 8,
              resize: "vertical",
              fontSize: 14,
              lineHeight: 1.7,
            }}
          />

          <button
            type="button"
            onClick={() => onApply?.(recognizedText)}
            style={{
              marginTop: 9,
              padding: "11px 15px",
              border: 0,
              borderRadius: 8,
              background: "#f47b20",
              color: "#fff",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            এই লেখা ব্যবহার করুন
          </button>
        </div>
      )}
    </div>
  );
}
