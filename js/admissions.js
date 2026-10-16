document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('admission-form');
  const message = document.getElementById('admission-form-message');

  if (!form) return;

  const modalOverlay = document.getElementById('admission-modal-overlay');

  function closeModal() {
    if (!modalOverlay) return;
    modalOverlay.classList.remove('active');
    modalOverlay.setAttribute('aria-hidden', 'true');
  }

  function openModal() {
    if (!modalOverlay) return;
    modalOverlay.classList.add('active');
    modalOverlay.setAttribute('aria-hidden', 'false');
    document.getElementById('admission-modal-ok')?.focus();
  }

  if (modalOverlay) {
    document.getElementById('admission-modal-close')?.addEventListener('click', closeModal);
    document.getElementById('admission-modal-ok')?.addEventListener('click', closeModal);

    modalOverlay.addEventListener('click', (event) => {
      if (event.target === modalOverlay) closeModal();
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && modalOverlay.classList.contains('active')) closeModal();
    });
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();

    const payload = {
      childFirstName: document.getElementById('child-first-name').value.trim(),
      childLastName: document.getElementById('child-last-name').value.trim(),
      gender: document.getElementById('child-gender').value,
      dateOfBirth: document.getElementById('child-dob').value,
      classApplied: document.getElementById('class-applied').value,
      academicSession: document.getElementById('academic-session').value,
      admissionYear: document.getElementById('admission-year').value,
      parentFirstName: document.getElementById('parent-first-name').value.trim(),
      parentLastName: document.getElementById('parent-last-name').value.trim(),
      parentPhone: document.getElementById('parent-phone').value.trim(),
      parentEmail: document.getElementById('parent-email').value.trim(),
      address: document.getElementById('address').value.trim(),
      city: document.getElementById('city').value.trim(),
      state: document.getElementById('state').value.trim(),
      previousSchool: document.getElementById('previous-school').value.trim()
    };

    message.textContent = 'Submitting application...';
    message.className = 'form-message info';

    try {
      const response = await fetch('/api/admissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Unable to submit application.');
      }

      message.textContent = 'Application submitted successfully! Please expect a text message or email about your admission status.';
      message.className = 'form-message success';
      form.reset();
      openModal();
    } catch (error) {
      message.textContent = error.message || 'Something went wrong.';
      message.className = 'form-message error';
    }
  });
});