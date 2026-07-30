import { useState, useRef, useEffect, useCallback, type ChangeEvent, type DragEvent, type KeyboardEvent } from 'react';
import axios from 'axios';
import './App.css';

const API_BASE_URL = 'http://localhost:3000';

interface ChatMessage {
  role: 'user' | 'ai';
  text: string;
  time: string;
}

interface UploadResult {
  status: string;
  fileName: string;
  totalChunks: number;
  totalPages: number;
}

interface Toast {
  id: number;
  type: 'success' | 'error';
  message: string;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getTimeString(): string {
  return new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

function ToastContainer({ toasts, onRemove }: { toasts: Toast[]; onRemove: (id: number) => void }) {
  return (
    <div className="toast-container">
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} onRemove={onRemove} />
      ))}
    </div>
  );
}

function ToastItem({ toast, onRemove }: { toast: Toast; onRemove: (id: number) => void }) {
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setExiting(true);
      setTimeout(() => onRemove(toast.id), 300);
    }, 4000);
    return () => clearTimeout(timer);
  }, [toast.id, onRemove]);

  return (
    <div className={`toast toast-${toast.type} ${exiting ? 'toast-exit' : ''}`}>
      <span>{toast.type === 'success' ? '✓' : '✕'}</span>
      <span>{toast.message}</span>
    </div>
  );
}

export function App() {
  const [file, setFile] = useState<File | null>(null);
  const [question, setQuestion] = useState('');
  const [chat, setChat] = useState<ChatMessage[]>([]);
  const [isUploaded, setIsUploaded] = useState(false);
  const [uploadLoading, setUploadLoading] = useState(false);
  const [askLoading, setAskLoading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [docInfo, setDocInfo] = useState<UploadResult | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  let toastIdRef = useRef(0);

  const addToast = useCallback((type: 'success' | 'error', message: string) => {
    const id = ++toastIdRef.current;
    setToasts((prev) => [...prev, { id, type, message }]);
  }, []);

  const removeToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const scrollToBottom = useCallback(() => {
    setTimeout(() => {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 50);
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [chat, askLoading, scrollToBottom]);

  const handleTextareaChange = (e: ChangeEvent<HTMLTextAreaElement>) => {
    setQuestion(e.target.value);
    const el = e.target;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 120) + 'px';
  };

  const validateFile = (f: File): boolean => {
    const isPdfMime = f.type === 'application/pdf';
    const isPdfName = f.name.toLowerCase().endsWith('.pdf');
    if (!isPdfMime && !isPdfName) {
      addToast('error', 'Selecione um arquivo PDF válido.');
      return false;
    }
    if (f.size > 10 * 1024 * 1024) {
      addToast('error', 'O arquivo deve ter no máximo 10MB.');
      return false;
    }
    return true;
  };

  const handleFileSelect = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f && validateFile(f)) {
      setFile(f);
    }
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    const f = e.dataTransfer.files?.[0];
    if (f && validateFile(f)) {
      setFile(f);
    }
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(true);
  };

  const handleDragLeave = () => {
    setDragOver(false);
  };

  const handleUpload = async () => {
    if (!file) return;

    setUploadLoading(true);

    const formData = new FormData();
    formData.append('file', file);

    try {
      const res = await axios.post<UploadResult>(`${API_BASE_URL}/ai/upload`, formData, {
        withCredentials: true,
      });
      setIsUploaded(true);
      setDocInfo(res.data);
      addToast('success', `PDF processado com sucesso! (${res.data.totalPages} páginas, ${res.data.totalChunks} blocos)`);
    } catch (error) {
      if (axios.isAxiosError(error)) {
        const responseMessage =
          (error.response?.data as { message?: string | string[] } | undefined)?.message ??
          'Erro ao enviar o PDF';
        const text = Array.isArray(responseMessage) ? responseMessage.join(', ') : responseMessage;
        addToast('error', text);
      } else {
        addToast('error', 'Erro ao enviar o PDF. Verifique a conexão.');
      }
    } finally {
      setUploadLoading(false);
    }
  };

  const handleAsk = async (customQuestion?: string) => {
    const q = customQuestion ?? question;
    if (!q.trim() || askLoading) return;

    const userMessage: ChatMessage = { role: 'user', text: q.trim(), time: getTimeString() };
    setChat((prev) => [...prev, userMessage]);
    setQuestion('');
    setAskLoading(true);

    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }

    try {
      const res = await axios.post(
        `${API_BASE_URL}/ai/ask`,
        { question: q.trim() },
        { withCredentials: true },
      );
      const aiMessage: ChatMessage = { role: 'ai', text: res.data.answer, time: getTimeString() };
      setChat((prev) => [...prev, aiMessage]);
    } catch (error) {
      let errorText = 'Erro ao obter resposta da IA.';
      if (axios.isAxiosError(error)) {
        const responseMessage =
          (error.response?.data as { message?: string | string[] } | undefined)?.message;
        if (responseMessage) {
          errorText = Array.isArray(responseMessage) ? responseMessage.join(', ') : responseMessage;
        }
      }
      const aiMessage: ChatMessage = { role: 'ai', text: errorText, time: getTimeString() };
      setChat((prev) => [...prev, aiMessage]);
    } finally {
      setAskLoading(false);
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleAsk();
    }
  };

  const handleNewDocument = async () => {
    try {
      await axios.delete(`${API_BASE_URL}/ai/clear`, { withCredentials: true });
    } catch {
    }
    setIsUploaded(false);
    setFile(null);
    setChat([]);
    setDocInfo(null);
    setQuestion('');
  };

  const suggestions = [
    'Qual o resumo geral do documento?',
    'Quais os pontos principais?',
    'Existe alguma conclusão?',
    'Quais dados ou estatísticas são mencionados?',
  ];

  return (
    <>
      <ToastContainer toasts={toasts} onRemove={removeToast} />

      <div className="app-container">
        <header className="app-header" id="app-header">
          <div className="header-brand">
            <div className="header-logo">📄</div>
            <div>
              <div className="header-title">PDF AI Assistant</div>
              <div className="header-subtitle">Análise inteligente de documentos</div>
            </div>
          </div>
          <div className="header-actions">
            {isUploaded && (
              <div className="header-status">
                <span className="status-dot" />
                Documento ativo
              </div>
            )}
          </div>
        </header>

        {!isUploaded ? (
          <div className="upload-container" id="upload-section">
            <div className="upload-card">
              <div className="upload-icon-wrapper">📑</div>
              <h1 className="upload-title">Analise seus PDFs com IA</h1>
              <p className="upload-description">
                Faça upload de um documento PDF e converse com o conteúdo usando inteligência artificial
              </p>

              <div
                className={`drop-zone ${dragOver ? 'drag-over' : ''}`}
                onClick={() => fileInputRef.current?.click()}
                onDrop={handleDrop}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                id="drop-zone"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,application/pdf"
                  onChange={handleFileSelect}
                  id="file-input"
                />
                <span className="drop-zone-icon">⬆️</span>
                <span className="drop-zone-text">
                  {dragOver ? 'Solte o arquivo aqui' : 'Clique ou arraste um PDF'}
                </span>
                <span className="drop-zone-hint">PDF • Máximo 10MB</span>
              </div>

              {file && (
                <div className="file-preview" id="file-preview">
                  <span className="file-preview-icon">📄</span>
                  <div className="file-preview-info">
                    <div className="file-preview-name">{file.name}</div>
                    <div className="file-preview-size">{formatFileSize(file.size)}</div>
                  </div>
                  <button
                    className="file-preview-remove"
                    onClick={(e) => {
                      e.stopPropagation();
                      setFile(null);
                    }}
                    title="Remover arquivo"
                    id="btn-remove-file"
                  >
                    ✕
                  </button>
                </div>
              )}

              <button
                className="btn-upload"
                onClick={handleUpload}
                disabled={!file || uploadLoading}
                id="btn-upload"
              >
                {uploadLoading ? (
                  <>
                    <span className="spinner" />
                    Processando...
                  </>
                ) : (
                  'Enviar e Indexar PDF'
                )}
              </button>
            </div>
          </div>
        ) : (
          <div className="chat-container" id="chat-section">
            <div className="document-bar" id="document-bar">
              <span className="document-bar-icon">📄</span>
              <div className="document-bar-info">
                <div className="document-bar-name">{docInfo?.fileName ?? 'Documento'}</div>
                <div className="document-bar-meta">
                  {docInfo ? `${docInfo.totalPages} páginas • ${docInfo.totalChunks} blocos indexados` : 'Processado'}
                </div>
              </div>
              <button className="btn-new-doc" onClick={handleNewDocument} id="btn-new-doc">
                Novo PDF
              </button>
            </div>

            <div className="chat-messages" id="chat-messages">
              {chat.length === 0 && !askLoading ? (
                <div className="chat-empty">
                  <span className="chat-empty-icon">💬</span>
                  <p className="chat-empty-text">
                    Seu PDF foi processado! Faça perguntas sobre o conteúdo do documento.
                  </p>
                  <div className="chat-empty-suggestions">
                    {suggestions.map((s) => (
                      <button
                        key={s}
                        className="suggestion-chip"
                        onClick={() => handleAsk(s)}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <>
                  {chat.map((msg, index) => (
                    <div key={index} className={`message message-${msg.role}`}>
                      <div className="message-avatar">
                        {msg.role === 'user' ? '👤' : '🤖'}
                      </div>
                      <div>
                        <div className="message-bubble">{msg.text}</div>
                        <div className="message-time">{msg.time}</div>
                      </div>
                    </div>
                  ))}

                  {askLoading && (
                    <div className="typing-indicator">
                      <div className="message-avatar" style={{ background: 'linear-gradient(135deg, #7c3aed, #a78bfa)' }}>
                        🤖
                      </div>
                      <div className="typing-bubble">
                        <span className="typing-dot" />
                        <span className="typing-dot" />
                        <span className="typing-dot" />
                      </div>
                    </div>
                  )}
                </>
              )}
              <div ref={chatEndRef} />
            </div>

            <div className="chat-input-container" id="chat-input-area">
              <div className="chat-input-wrapper">
                <textarea
                  ref={textareaRef}
                  className="chat-input"
                  value={question}
                  onChange={handleTextareaChange}
                  onKeyDown={handleKeyDown}
                  placeholder="Pergunte algo sobre o PDF..."
                  rows={1}
                  disabled={askLoading}
                  id="chat-input"
                />
                <button
                  className="btn-send"
                  onClick={() => handleAsk()}
                  disabled={!question.trim() || askLoading}
                  title="Enviar pergunta"
                  id="btn-send"
                >
                  ➤
                </button>
              </div>
              <div className="chat-input-hint">
                Pressione Enter para enviar • Shift+Enter para nova linha
              </div>
            </div>
          </div>
        )}
      </div>
    </>

  );
}