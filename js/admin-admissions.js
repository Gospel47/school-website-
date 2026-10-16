(() => {
  const admissionsList = document.getElementById('admissions-list');
  const searchInput = document.getElementById('admission-search');
  let admissions = [];

  function escapeHtml(value) {
    return String(value ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#039;');
  }

  function showToast(message) {
    let toast = document.querySelector('.peniel-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.className = 'peniel-toast';
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    requestAnimationFrame(() => toast.classList.add('show'));
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => {
      toast.classList.remove('show');
    }, 4500);
  }

  function statusClass(status) {
    switch (status) {
      case 'accepted':
        return 'active';
      case 'rejected':
        return '';
      case 'reviewing':
        return '';
      case 'pending':
      default:
        return '';
    }
  }

  function render() {
    if (!admissionsList) return;

    const query = (searchInput?.value || '').toLowerCase().trim();
    const filtered = admissions.filter(a => {
      const text = [
        a.applicationId,
        a.childFirstName,
        a.childLastName,
        a.parentFirstName,
        a.parentLastName,
        a.parentPhone,
        a.parentEmail,
        a.classApplied
      ].join(' ').toLowerCase();
      return text.includes(query);
    });

    if (!filtered.length) {
      admissionsList.innerHTML = '<tr><td colspan="7">No admission applications found.</td></tr>';
      return;
    }

    admissionsList.innerHTML = filtered.map(a => {
      const childName = `${a.childFirstName || ''} ${a.childLastName || ''}`.trim();
      const parentName = `${a.parentFirstName || ''} ${a.parentLastName || ''}`.trim();
      return `
        <tr>
          <td>${escapeHtml(a.applicationId)}</td>
          <td><strong>${escapeHtml(childName)}</strong></td>
          <td>${escapeHtml(a.classApplied || '—')}</td>
          <td>${escapeHtml(parentName)}</td>
          <td>${escapeHtml(a.parentPhone || '—')}</td>
          <td><span class="status ${statusClass(a.status)}">${escapeHtml(a.status || 'pending')}</span></td>
          <td>
            <select class="admission-status" data-id="${a.id}" data-current="${escapeHtml(a.status || 'pending')}">
              <option value="pending" ${a.status === 'pending' ? 'selected' : ''}>Pending</option>
              <option value="reviewing" ${a.status === 'reviewing' ? 'selected' : ''}>Reviewing</option>
              <option value="accepted" ${a.status === 'accepted' ? 'selected' : ''}>Accepted</option>
              <option value="rejected" ${a.status === 'rejected' ? 'selected' : ''}>Rejected</option>
            </select>
          </td>
        </tr>
      `;
    }).join('');

    document.querySelectorAll('.admission-status').forEach(select => {
      select.addEventListener('change', async (e) => {
        const id = e.target.dataset.id;
        const status = e.target.value;
        try {
          const token = localStorage.getItem('adminToken');
          const res = await fetch(`/api/admin/admissions/${id}/status`, {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              ...(token ? { 'Authorization': `Bearer ${token}` } : {})
            },
            body: JSON.stringify({ status })
          });
          const data = await res.json();
          if (!res.ok || !data.success) throw new Error(data.message || 'Failed to update');
          const app = admissions.find(a => String(a.id) === String(id));
          if (app) app.status = status;
          render();
          if (data.notification) {
            showToast(`Status set to ${status}. ${data.notification.summary}`);
          }
        } catch (err) {
          alert(err.message);
          e.target.value = e.target.dataset.current;
        }
      });
    });
  }

  async function load() {
    if (!admissionsList) return;
    try {
      const token = localStorage.getItem('adminToken');
      const res = await fetch('/api/admin/admissions', {
        headers: token ? { 'Authorization': `Bearer ${token}` } : {}
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || 'Failed to load');
      admissions = data.admissions || [];
      render();
    } catch (err) {
      admissionsList.innerHTML = `<tr><td colspan="7">${escapeHtml(err.message)}</td></tr>`;
    }
  }

  searchInput?.addEventListener('input', render);
  document.addEventListener('DOMContentLoaded', load);
  load();
})();
