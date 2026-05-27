"use client";

import { useMemo, useState } from "react";
import { Delete, Hash, PhoneCall, RotateCcw, SendHorizontal } from "lucide-react";
import { postFormText } from "../lib/api";

type Props = {
  onSessionComplete: (orderId?: string) => Promise<void> | void;
};

type TranscriptLine = {
  input: string;
  response: string;
};

const quickFlows = [
  { label: "Pickup", sequence: ["1", "1"] },
  { label: "Inputs", sequence: ["2", "1"] },
  { label: "Spraying", sequence: ["3", "1"] },
  { label: "Status", sequence: ["4", "1001"] }
];

function cleanResponse(value: string) {
  return value.replace(/^(CON|END)\s*/, "");
}

function orderIdFromResponse(value: string) {
  const match = value.match(/Order\s+(ORD-\d+)/i);
  return match ? match[1].toLowerCase() : undefined;
}

export function UssdSimulator({ onSessionComplete }: Props) {
  const [sessionId, setSessionId] = useState(() => `demo-${Date.now()}`);
  const [path, setPath] = useState("");
  const [screen, setScreen] = useState("Dial *384*900# to start");
  const [draft, setDraft] = useState("");
  const [transcript, setTranscript] = useState<TranscriptLine[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isComplete, setIsComplete] = useState(false);

  const displayPath = useMemo(() => (path ? `*384*900# ${path}` : "*384*900#"), [path]);

  async function submit(nextPath: string, label: string) {
    setIsLoading(true);
    try {
      const response = await postFormText("/api/at/ussd", {
        sessionId,
        serviceCode: "*384*900#",
        phoneNumber: "+254711000101",
        text: nextPath
      });

      setPath(nextPath);
      setScreen(cleanResponse(response));
      setTranscript((current) => [
        { input: label, response: cleanResponse(response) },
        ...current.slice(0, 4)
      ]);

      if (response.startsWith("END")) {
        setIsComplete(true);
        await onSessionComplete(orderIdFromResponse(response));
      }
    } finally {
      setIsLoading(false);
    }
  }

  async function dial() {
    await submit("", "Dial *384*900#");
    setIsComplete(false);
  }

  async function sendValue(value: string) {
    if (isComplete) return;
    const nextPath = path ? `${path}*${value}` : value;
    await submit(nextPath, value);
  }

  async function sendDraft() {
    const value = draft.trim();
    if (!value) return;
    setDraft("");
    await sendValue(value);
  }

  async function runQuickFlow(sequence: string[]) {
    reset(false);
    await submit("", "Dial *384*900#");

    let nextPath = "";
    for (const step of sequence) {
      nextPath = nextPath ? `${nextPath}*${step}` : step;
      await submit(nextPath, step);
    }
  }

  function reset(clearTranscript = true) {
    setSessionId(`demo-${Date.now()}`);
    setPath("");
    setScreen("Dial *384*900# to start");
    setDraft("");
    setIsComplete(false);
    if (clearTranscript) {
      setTranscript([]);
    }
  }

  return (
    <div className="ussd-simulator">
      <div className="phone-shell">
        <div className="phone-status">
          <span>MavunoTel</span>
          <span>USSD</span>
        </div>
        <div className="phone-screen">
          <small>{displayPath}</small>
          <pre>{screen}</pre>
        </div>
        <div className="ussd-input-row">
          <input
            aria-label="USSD input"
            value={draft}
            placeholder="Reply"
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                void sendDraft();
              }
            }}
          />
          <button className="icon-button compact" onClick={sendDraft} title="Send reply">
            <SendHorizontal size={16} />
          </button>
        </div>
        <div className="keypad">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#"].map(
            (key) => (
              <button
                key={key}
                onClick={() => {
                  if (key === "#") {
                    void sendDraft();
                  } else if (key === "*") {
                    setDraft((current) => `${current}*`);
                  } else {
                    setDraft((current) => `${current}${key}`);
                  }
                }}
              >
                {key === "#" ? <Hash size={15} /> : key}
              </button>
            )
          )}
        </div>
        <div className="phone-actions">
          <button onClick={dial} disabled={isLoading}>
            <PhoneCall size={16} />
            Dial
          </button>
          <button onClick={() => reset()}>
            <RotateCcw size={16} />
            Reset
          </button>
          <button onClick={() => setDraft((current) => current.slice(0, -1))}>
            <Delete size={16} />
          </button>
        </div>
      </div>

      <div className="ussd-side">
        <div className="quick-flow-grid">
          {quickFlows.map((flow) => (
            <button
              key={flow.label}
              className="quick-flow"
              onClick={() => void runQuickFlow(flow.sequence)}
              disabled={isLoading}
            >
              {flow.label}
            </button>
          ))}
        </div>
        <div className="transcript-list">
          {transcript.length === 0 ? (
            <p>Run a farmer request and the dispatcher queue will update live.</p>
          ) : (
            transcript.map((line, index) => (
              <article key={`${line.input}-${index}`}>
                <strong>{line.input}</strong>
                <small>{line.response}</small>
              </article>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
