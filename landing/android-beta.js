(function () {
  'use strict';

  const config = window.NOOKLY_CONFIG || {};
  const supabaseUrl = String(config.supabaseUrl || '').replace(/\/+$/, '');
  const publishableKey = String(config.supabasePublishableKey || '').trim();

  const form = document.getElementById('android-beta-form');
  const emailInput = document.getElementById('android-beta-email-input');
  const submitButton = document.getElementById('android-beta-submit');
  const status = document.getElementById('android-beta-status');
  const privacyNote = document.getElementById('android-beta-privacy');
  const successBox = document.getElementById('android-beta-success');
  const successTitle = document.getElementById('android-beta-success-title');
  const successCopy = document.getElementById('android-beta-success-copy');
  const savedEmailEl = document.getElementById('android-beta-saved-email');
  const groupLink = document.getElementById('android-beta-group-link');
  const closedBox = document.getElementById('android-beta-closed');

  if (!form || !emailInput || !submitButton || !status || !successBox || !closedBox) return;

  const fallbackGroupUrl = String(config.androidBetaGroupUrl || 'https://chat.whatsapp.com/F5FCx3KpMsgAytPHeTQreZ?s=cl&p=i&iam=2').trim();

  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const sourcePattern = /^[a-z0-9_-]{1,64}$/;
  const defaultButtonLabel = 'Entrar na lista do Beta';
  let pending = false;

  function detectSource() {
    try {
      const params = new URLSearchParams(window.location.search);
      const raw = (params.get('src') || params.get('utm_source') || '').trim().toLowerCase();
      return sourcePattern.test(raw) ? raw : 'landing_android';
    } catch {
      return 'landing_android';
    }
  }

  function setStatus(message, state) {
    status.textContent = message;
    status.dataset.state = state || '';
  }

  function triggerFieldNudge() {
    emailInput.classList.remove('is-nudged');
    void emailInput.offsetWidth;
    emailInput.classList.add('is-nudged');
  }

  function setInvalid(isInvalid) {
    if (isInvalid) {
      emailInput.setAttribute('aria-invalid', 'true');
      triggerFieldNudge();
    } else {
      emailInput.removeAttribute('aria-invalid');
      emailInput.classList.remove('is-nudged');
    }
  }

  function showSuccess(email, alreadyJoined, groupUrl) {
    form.hidden = true;
    if (privacyNote) privacyNote.hidden = true;
    closedBox.hidden = true;

    const resolvedGroupUrl = typeof groupUrl === 'string' && groupUrl.startsWith('https://')
      ? groupUrl
      : fallbackGroupUrl;
    if (groupLink && resolvedGroupUrl) {
      groupLink.href = resolvedGroupUrl;
    }

    if (alreadyJoined) {
      successTitle.textContent = 'Você já está na lista.';
      successCopy.textContent = '';
      successCopy.append('O endereço ');
      savedEmailEl.textContent = email;
      successCopy.append(savedEmailEl);
      successCopy.append(' já estava inscrito no Beta Android. Entre no grupo abaixo para acompanhar as liberações na Google Play.');
    } else {
      successTitle.textContent = 'Seu lugar está guardado.';
      successCopy.textContent = '';
      successCopy.append('Registramos ');
      savedEmailEl.textContent = email;
      successCopy.append(savedEmailEl);
      successCopy.append('. Agora entre no grupo do Beta para acompanhar a liberação na Google Play e trocar feedback.');
    }

    successBox.hidden = false;
    successBox.classList.add('is-entering');
  }

  function showClosed() {
    form.hidden = true;
    if (privacyNote) privacyNote.hidden = true;
    successBox.hidden = true;
    closedBox.hidden = false;
    closedBox.classList.add('is-entering');
  }

  emailInput.addEventListener('input', function () {
    setInvalid(false);
    if (status.dataset.state === 'error') {
      setStatus('', '');
    }
  });

  async function submitWaitlist(email) {
    if (!supabaseUrl || !publishableKey) throw new Error('configuration_missing');

    const response = await fetch(`${supabaseUrl}/functions/v1/android-beta-waitlist`, {
      method: 'POST',
      headers: {
        apikey: publishableKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email,
        source: detectSource(),
      }),
    });

    let result;
    try {
      result = await response.json();
    } catch {
      throw new Error('invalid_response');
    }

    return { response, result };
  }

  form.addEventListener('submit', async function (event) {
    event.preventDefault();
    if (pending) return;

    const email = emailInput.value.trim().toLowerCase();
    emailInput.value = email;

    if (!email || email.length > 254 || !emailPattern.test(email)) {
      setInvalid(true);
      setStatus('Digite um e-mail válido da sua conta Google Play.', 'error');
      emailInput.focus();
      return;
    }

    pending = true;
    setInvalid(false);
    emailInput.disabled = true;
    submitButton.disabled = true;
    submitButton.textContent = 'Garantindo sua vaga…';
    setStatus('Enviando sua inscrição.', 'pending');

    const slowTimer = window.setTimeout(function () {
      if (pending) {
        setStatus('Ainda enviando sua inscrição…', 'pending');
      }
    }, 2000);

    try {
      const { response, result } = await submitWaitlist(email);

      if (response.ok && result.status === 'joined') {
        showSuccess(email, false, result.groupUrl);
        return;
      }

      if (response.ok && result.status === 'already_joined') {
        showSuccess(email, true, result.groupUrl);
        return;
      }

      if (response.status === 410 || result.error === 'waitlist_closed') {
        showClosed();
        return;
      }

      if (result.error === 'invalid_email') {
        setInvalid(true);
        setStatus('Digite um e-mail válido da sua conta Google Play.', 'error');
        return;
      }

      setStatus('Não foi possível concluir agora. Tente novamente em instantes.', 'error');
    } catch {
      setStatus('Não foi possível conectar ao Nookly agora. Tente novamente em instantes.', 'error');
    } finally {
      window.clearTimeout(slowTimer);
      pending = false;
      emailInput.disabled = false;
      submitButton.disabled = false;
      submitButton.textContent = defaultButtonLabel;
    }
  });
})();
