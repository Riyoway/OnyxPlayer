const modalOverlay = document.getElementById('modal-overlay');
const modalTitle = document.getElementById('modal-title');
const modalMessage = document.getElementById('modal-message');
const modalInput = document.getElementById('modal-input');
const modalOkBtn = document.getElementById('modal-ok-btn');
const modalCancelBtn = document.getElementById('modal-cancel-btn');
let modalResolve = null;

export function showModal({ title = 'Confirm', message = '', okText = 'OK', cancelText = 'Cancel', showInput = false, placeholder = '', defaultValue = '' }) {
  return new Promise((resolve) => {
    modalTitle.textContent = title;
    modalMessage.textContent = message;
    modalMessage.style.display = message ? 'block' : 'none';
    modalInput.style.display = showInput ? 'block' : 'none';
    modalInput.value = defaultValue;
    modalInput.placeholder = placeholder;
    modalOkBtn.textContent = okText;
    modalCancelBtn.textContent = cancelText;
    modalCancelBtn.style.display = cancelText ? 'block' : 'none';
    modalOverlay.classList.add('open');
    if (showInput) setTimeout(() => modalInput.focus(), 50);
    modalResolve = resolve;
  });
}

modalOkBtn.addEventListener('click', () => {
  if (modalResolve) {
    const val = modalInput.style.display !== 'none' ? modalInput.value : true;
    modalResolve(val);
    modalResolve = null;
  }
  modalOverlay.classList.remove('open');
});

modalCancelBtn.addEventListener('click', () => {
  if (modalResolve) { modalResolve(null); modalResolve = null; }
  modalOverlay.classList.remove('open');
});

modalInput.addEventListener('keypress', (e) => { if (e.key === 'Enter') modalOkBtn.click(); });
