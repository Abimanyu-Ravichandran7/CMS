import { useId, useRef, useState } from 'react';
import { mediaApi } from '../../api/mediaApi.js';

// Kept in step with WEBSITE_IMAGE_MAX_BYTES on the server: one image per
// upload request, which must stay inside a serverless request's size limit.
const MAX_IMAGE_BYTES = 2.5 * 1024 * 1024;
const MEDIA_PREFIX = '/api/v1/public/media/';

export default function ImageInput({ value = '', onChange, allowUrl = true, accept = 'image/*', id, label }) {
  // The caller passes an id when it has its own <label htmlFor>; otherwise one
  // is generated so the URL field is never left unnamed.
  const autoId = useId();
  const fieldId = id || autoId;
  const inputRef = useRef(null);
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // The image is uploaded as soon as it is chosen; the record then stores only
  // its address, so saving a record never carries the image itself.
  const readFile = (file) => {
    if (!file) return;
    setError('');
    if (file.size > MAX_IMAGE_BYTES) {
      setError('That image is over 2.5 MB. Please choose a smaller file.');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      setBusy(true);
      try {
        const res = await mediaApi.upload(reader.result);
        onChange(res.data.url);
      } catch (e) {
        setError(e.message || 'The image could not be uploaded.');
      } finally {
        setBusy(false);
      }
    };
    reader.onerror = () => setError('That file could not be read.');
    reader.readAsDataURL(file);
  };

  const isFile = typeof value === 'string' && (value.startsWith('data:') || value.startsWith(MEDIA_PREFIX));

  return (
    <div className="image-input">
      <div
        className={`image-input__drop${drag ? ' is-dragging' : ''}`}
        onClick={() => inputRef.current && inputRef.current.click()}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); readFile(e.dataTransfer.files && e.dataTransfer.files[0]); }}
        role="button"
        tabIndex={0}
        aria-label={label ? `${label}: choose an image file` : 'Choose an image file'}
        onKeyDown={(e) => {
          // role="button" has to answer Enter and Space like a real button.
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            if (inputRef.current) inputRef.current.click();
          }
        }}
      >
        {busy ? (
          <div className="image-input__placeholder"><span>Uploading...</span></div>
        ) : value ? (
          <img src={value} alt="preview" className="image-input__preview" />
        ) : (
          <div className="image-input__placeholder">
            <span className="image-input__icon">🖼</span>
            <span>Click to choose a file or drag & drop here</span>
          </div>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept={accept}
        aria-label={label ? `${label}: upload a file` : 'Upload an image file'}
        hidden
        onChange={(e) => readFile(e.target.files && e.target.files[0])}
      />

      <div className="image-input__controls">
        <button type="button" className="admin-outline-btn" onClick={() => inputRef.current && inputRef.current.click()}>
          Choose File
        </button>
        {value ? (
          <button type="button" className="admin-icon-btn danger" onClick={() => onChange('')}>Remove</button>
        ) : null}
      </div>

      {error ? <div className="admin-alert error image-input__note" role="alert">{error}</div> : null}

      {isFile ? (
        <div className="admin-alert info image-input__note">
          Uploaded from device{allowUrl ? ' - or paste a URL below to use an external image instead.' : ''}
        </div>
      ) : null}

      {allowUrl ? (
        <div className="admin-form" style={{ marginTop: '8px' }}>
          <div className="field">
            <label htmlFor={`${fieldId}-url`}>...or paste an image URL</label>
            <input
              id={`${fieldId}-url`}
              type="text"
              value={isFile ? '' : value}
              placeholder="https://..."
              onChange={(e) => onChange(e.target.value)}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
