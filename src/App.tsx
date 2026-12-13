import React, { useState, useEffect, useRef } from 'react';

type Tab = 'api' | 'serial' | 'simulator';

interface LogEntry {
  id: string;
  timestamp: string;
  direction: 'TX' | 'RX' | 'SYS';
  data: string;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<Tab>('api');

  // --- 1. API Tester State ---
  const [method, setMethod] = useState<'GET' | 'POST' | 'PUT' | 'DELETE'>('GET');
  const [url, setUrl] = useState('https://typicode.com');
  const [headers, setHeaders] = useState('{\n  "Content-Type": "application/json"\n}');
  const [body, setBody] = useState('{\n  "title": "DevBridge Test",\n  "completed": true\n}');
  const [apiResponse, setApiResponse] = useState<string>('');
  const [apiStatus, setApiStatus] = useState<string>('');
  const [apiLoading, setApiLoading] = useState<boolean>(false);

  // --- 2. Hardware Serial Monitor State ---
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [port, setPort] = useState<any>(null);
  const [baudRate, setBaudRate] = useState<number>(115200);
  const [serialConnected, setSerialConnected] = useState<boolean>(false);
  const [serialLogs, setSerialLogs] = useState<LogEntry[]>([]);
  const [serialInput, setSerialInput] = useState<string>('');
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const readerRef = useRef<any>(null);
  const logEndRef = useRef<HTMLDivElement | null>(null);

  // --- 3. Mock Device Simulator State ---
  const [simRunning, setSimRunning] = useState<boolean>(false);
  const [simIntervalMs, setSimIntervalMs] = useState<number>(1500);
  const [simTemp, setSimTemp] = useState<number>(24.5);
  const [simVoltage, setSimVoltage] = useState<number>(3.3);
  const [simLogs, setSimLogs] = useState<string[]>([]);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [serialLogs, simLogs]);

  // --- API Tester Handler ---
  const handleSendRequest = async () => {
    setApiLoading(true);
    setApiResponse('');
    setApiStatus('');
    const start = performance.now();

    try {
      const parsedHeaders: Record<string, string> = headers.trim() ? JSON.parse(headers) : {};
      const options: RequestInit = {
        method,
        headers: parsedHeaders,
      };
      if (method !== 'GET' && body.trim()) {
        options.body = body;
      }

      const res = await fetch(url, options);
      const elapsed = Math.round(performance.now() - start);
      setApiStatus(`${res.status} ${res.statusText} (${elapsed} ms)`);

      const text = await res.text();
      try {
        setApiResponse(JSON.stringify(JSON.parse(text), null, 2));
      } catch {
        setApiResponse(text);
      }
    } catch (err: unknown) {
      setApiStatus('ERROR');
      setApiResponse(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setApiLoading(false);
    }
  };

  // --- Web Serial Handlers ---
  const addSerialLog = (direction: 'TX' | 'RX' | 'SYS', data: string) => {
    setSerialLogs((prev) => [
      ...prev.slice(-199),
      {
        id: `${Date.now()}-${Math.random()}`,
        timestamp: new Date().toLocaleTimeString(),
        direction,
        data,
      },
    ]);
  };

  const connectSerial = async () => {
    if (!('serial' in navigator)) {
      addSerialLog('SYS', 'Web Serial API not supported. Use Chrome or Edge on localhost/HTTPS.');
      return;
    }
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const selectedPort = await (navigator as any).serial.requestPort();
      await selectedPort.open({ baudRate });
      setPort(selectedPort);
      setSerialConnected(true);
      addSerialLog('SYS', `Connected at ${baudRate} baud.`);
      readSerialLoop(selectedPort);
    } catch (err: unknown) {
      addSerialLog('SYS', `Connection failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const readSerialLoop = async (activePort: any) => {
    const textDecoder = new TextDecoderStream();
    activePort.readable.pipeTo(textDecoder.writable);
    const reader = textDecoder.readable.getReader();
    readerRef.current = reader;

    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        if (value) {
          addSerialLog('RX', value.trim());
        }
      }
    } catch (err: unknown) {
      addSerialLog('SYS', `Read error: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      reader.releaseLock();
    }
  };

  const disconnectSerial = async () => {
    try {
      if (readerRef.current) {
        await readerRef.current.cancel();
      }
      if (port) {
        await port.close();
      }
    } catch {
      // Ignore close errors
    } finally {
      setPort(null);
      setSerialConnected(false);
      addSerialLog('SYS', 'Disconnected.');
    }
  };

  const sendSerialData = async () => {
    if (!port || !port.writable || !serialInput.trim()) return;
    const writer = port.writable.getWriter();
    try {
      const encoded = new TextEncoder().encode(serialInput + '\n');
      await writer.write(encoded);
      addSerialLog('TX', serialInput);
      setSerialInput('');
    } catch (err: unknown) {
      addSerialLog('SYS', `Write error: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      writer.releaseLock();
    }
  };

  // --- Mock Device Simulator Loop ---
  useEffect(() => {
    if (!simRunning) return;

    const timer = setInterval(() => {
      setSimTemp((prevTemp) => {
        const nextTemp = +(prevTemp + (Math.random() - 0.5) * 0.8).toFixed(2);
        const nextVolt = +(3.25 + Math.random() * 0.1).toFixed(2);
        setSimVoltage(nextVolt);

        const payload = JSON.stringify({
          deviceId: 'DEV-BRIDGE-01',
          ts: new Date().toISOString(),
          tempC: nextTemp,
          vcc: nextVolt,
          status: 'OK',
        });

        setSimLogs((prev) => [...prev.slice(-99), payload]);
        return nextTemp;
      });
    }, simIntervalMs);

    return () => clearInterval(timer);
  }, [simRunning, simIntervalMs]);

  return (
    <div style={styles.container}>
      <header style={styles.header}>
        <div style={styles.brand}>DevBridge Workbench</div>
        <nav style={styles.nav}>
          <button
            type="button"
            style={activeTab === 'api' ? styles.activeTab : styles.tab}
            onClick={() => setActiveTab('api')}
          >
            API Tester
          </button>
          <button
            type="button"
            style={activeTab === 'serial' ? styles.activeTab : styles.tab}
            onClick={() => setActiveTab('serial')}
          >
            Hardware Serial Monitor
          </button>
          <button
            type="button"
            style={activeTab === 'simulator' ? styles.activeTab : styles.tab}
            onClick={() => setActiveTab('simulator')}
          >
            Mock Device Simulator
          </button>
        </nav>
      </header>

      <main style={styles.main}>
        {activeTab === 'api' && (
          <section style={styles.panel}>
            <div style={styles.row}>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value as 'GET' | 'POST' | 'PUT' | 'DELETE')}
                style={styles.select}
              >
                <option value="GET">GET</option>
                <option value="POST">POST</option>
                <option value="PUT">PUT</option>
                <option value="DELETE">DELETE</option>
              </select>
              <input
                type="text"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://typicode.com"
                style={styles.inputFlex}
              />
              <button
                type="button"
                onClick={handleSendRequest}
                disabled={apiLoading}
                style={styles.primaryBtn}
              >
                {apiLoading ? 'Sending...' : 'Send'}
              </button>
            </div>

            <div style={styles.gridTwo}>
              <div>
                <label style={styles.label}>Headers (JSON)</label>
                <textarea
                  value={headers}
                  onChange={(e) => setHeaders(e.target.value)}
                  rows={5}
                  style={styles.textarea}
                />
              </div>
              <div>
                <label style={styles.label}>Body (JSON)</label>
                <textarea
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  rows={5}
                  disabled={method === 'GET'}
                  style={styles.textarea}
                />
              </div>
            </div>

            <div>
              <div style={styles.rowBetween}>
                <label style={styles.label}>Response</label>
                {apiStatus && <span style={styles.badge}>{apiStatus}</span>}
              </div>
              <pre style={styles.console}>{apiResponse || '// Response output will appear here'}</pre>
            </div>
          </section>
        )}

        {activeTab === 'serial' && (
          <section style={styles.panel}>
            <div style={styles.row}>
              <select
                value={baudRate}
                onChange={(e) => setBaudRate(Number(e.target.value))}
                disabled={serialConnected}
                style={styles.select}
              >
                <option value={9600}>9600 baud</option>
                <option value={57600}>57600 baud</option>
                <option value={115200}>115200 baud</option>
                <option value={921600}>921600 baud</option>
              </select>
              {serialConnected ? (
                <button type="button" onClick={disconnectSerial} style={styles.dangerBtn}>
                  Disconnect
                </button>
              ) : (
                <button type="button" onClick={connectSerial} style={styles.primaryBtn}>
                  Connect
                </button>
              )}
            </div>

            <div style={styles.consoleWrap}>
              <pre style={styles.consoleSerial}>
                {serialLogs.length
                  ? serialLogs
                      .map((log) => `[${log.timestamp}] ${log.direction}: ${log.data}`)
                      .join('\n')
                  : '// Serial output will appear here'}
              </pre>
              <div ref={logEndRef} />
            </div>

            <div style={styles.row}>
              <input
                type="text"
                value={serialInput}
                onChange={(e) => setSerialInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void sendSerialData();
                }}
                disabled={!serialConnected}
                placeholder="Enter serial data"
                style={styles.inputFlex}
              />
              <button
                type="button"
                onClick={sendSerialData}
                disabled={!serialConnected || !serialInput.trim()}
                style={styles.primaryBtn}
              >
                Send
              </button>
            </div>
          </section>
        )}

        {activeTab === 'simulator' && (
          <section style={styles.panel}>
            <div style={styles.rowBetween}>
              <div>
                <label style={styles.label}>Update interval (ms)</label>
                <input
                  type="number"
                  min={100}
                  step={100}
                  value={simIntervalMs}
                  onChange={(e) => setSimIntervalMs(Math.max(100, Number(e.target.value)))}
                  style={styles.numberInput}
                />
              </div>
              <button
                type="button"
                onClick={() => setSimRunning((running) => !running)}
                style={simRunning ? styles.dangerBtn : styles.primaryBtn}
              >
                {simRunning ? 'Stop simulator' : 'Start simulator'}
              </button>
            </div>

            <div style={styles.gridTwo}>
              <div style={styles.metricCard}>
                <span style={styles.metricLabel}>Temperature</span>
                <strong style={styles.metricValue}>{simTemp.toFixed(2)} C</strong>
              </div>
              <div style={styles.metricCard}>
                <span style={styles.metricLabel}>Voltage</span>
                <strong style={styles.metricValue}>{simVoltage.toFixed(2)} V</strong>
              </div>
            </div>

            <div>
              <label style={styles.label}>Device output</label>
              <pre style={styles.console}>
                {simLogs.length ? simLogs.join('\n') : '// Device telemetry will appear here'}
              </pre>
              <div ref={logEndRef} />
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  container: {
    minHeight: '100vh',
    background: '#0f172a',
    color: '#e2e8f0',
    fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '24px',
    padding: '16px 24px',
    background: '#111827',
    borderBottom: '1px solid #334155',
  },
  brand: {
    fontSize: '18px',
    fontWeight: 700,
    whiteSpace: 'nowrap',
  },
  nav: {
    display: 'flex',
    gap: '8px',
  },
  tab: {
    padding: '8px 12px',
    border: '1px solid #334155',
    borderRadius: '6px',
    background: 'transparent',
    color: '#cbd5e1',
    cursor: 'pointer',
  },
  activeTab: {
    padding: '8px 12px',
    border: '1px solid #38bdf8',
    borderRadius: '6px',
    background: '#0c4a6e',
    color: '#ffffff',
    cursor: 'pointer',
  },
  main: {
    maxWidth: '1100px',
    margin: '0 auto',
    padding: '24px',
  },
  panel: {
    display: 'flex',
    flexDirection: 'column',
    gap: '20px',
    padding: '20px',
    border: '1px solid #334155',
    borderRadius: '10px',
    background: '#1e293b',
  },
  row: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
  },
  rowBetween: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '12px',
  },
  gridTwo: {
    display: 'grid',
    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
    gap: '16px',
  },
  select: {
    height: '40px',
    padding: '0 10px',
    border: '1px solid #475569',
    borderRadius: '6px',
    background: '#0f172a',
    color: '#f8fafc',
  },
  inputFlex: {
    flex: 1,
    minWidth: 0,
    height: '40px',
    boxSizing: 'border-box',
    padding: '0 12px',
    border: '1px solid #475569',
    borderRadius: '6px',
    background: '#0f172a',
    color: '#f8fafc',
  },
  numberInput: {
    height: '40px',
    width: '140px',
    boxSizing: 'border-box',
    marginTop: '6px',
    padding: '0 12px',
    border: '1px solid #475569',
    borderRadius: '6px',
    background: '#0f172a',
    color: '#f8fafc',
  },
  primaryBtn: {
    height: '40px',
    padding: '0 16px',
    border: 'none',
    borderRadius: '6px',
    background: '#0284c7',
    color: '#ffffff',
    fontWeight: 600,
    cursor: 'pointer',
  },
  dangerBtn: {
    height: '40px',
    padding: '0 16px',
    border: 'none',
    borderRadius: '6px',
    background: '#dc2626',
    color: '#ffffff',
    fontWeight: 600,
    cursor: 'pointer',
  },
  label: {
    display: 'block',
    marginBottom: '6px',
    color: '#cbd5e1',
    fontSize: '14px',
  },
  textarea: {
    width: '100%',
    boxSizing: 'border-box',
    resize: 'vertical',
    padding: '10px',
    border: '1px solid #475569',
    borderRadius: '6px',
    background: '#0f172a',
    color: '#e2e8f0',
    fontFamily: 'ui-monospace, SFMono-Regular, Consolas, monospace',
  },
  badge: {
    padding: '4px 8px',
    borderRadius: '999px',
    background: '#334155',
    color: '#bae6fd',
    fontSize: '12px',
  },
  console: {
    minHeight: '180px',
    margin: 0,
    padding: '12px',
    overflow: 'auto',
    border: '1px solid #334155',
    borderRadius: '6px',
    background: '#020617',
    color: '#a7f3d0',
    fontFamily: 'ui-monospace, SFMono-Regular, Consolas, monospace',
    whiteSpace: 'pre-wrap',
  },
  consoleWrap: {
    minHeight: '220px',
  },
  consoleSerial: {
    minHeight: '220px',
    margin: 0,
    padding: '12px',
    overflow: 'auto',
    border: '1px solid #334155',
    borderRadius: '6px',
    background: '#020617',
    color: '#a7f3d0',
    fontFamily: 'ui-monospace, SFMono-Regular, Consolas, monospace',
  },
  metricCard: {
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
    padding: '20px',
    border: '1px solid #475569',
    borderRadius: '8px',
    background: '#0f172a',
  },
  metricLabel: {
    color: '#94a3b8',
    fontSize: '14px',
  },
  metricValue: {
    color: '#38bdf8',
    fontSize: '28px',
  },
};

