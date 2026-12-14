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
  const channelButtons = Array.from(document.querySelectorAll('[data-invite-channel]'));
  const whatsappPanel = document.getElementById('android-beta-whatsapp-panel');
  const socialPanel = document.getElementById('android-beta-social-panel');
  const socialLabel = document.getElementById('android-beta-social-label');
  const socialHandleInput = document.getElementById('android-beta-social-handle');
  const preferenceSubmit = document.getElementById('android-beta-preference-submit');
  const preferenceStatus = document.getElementById('android-beta-preference-status');

  if (!form || !emailInput || !submitButton || !status || !successBox || !closedBox) return;

  const fallbackGroupUrl = String(config.androidBetaGroupUrl || 'https://chat.whatsapp.com/F5FCx3KpMsgAytPHeTQreZ?s=cl&p=i&iam=2').trim();
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const sourcePattern = /^[a-z0-9_-]{1,64}$/;
  const defaultButtonLabel = 'Entrar na lista do Beta';
  const preferenceStoragePrefix = 'nookly.android-beta.preference.';
  let pending = false;
  let preferencePending = false;
  let preferenceToken = '';
  let currentEmail = '';
  let currentPreference = { channel: null, handle: null };
  let selectedChannel = null;

  function detectSource() {
    try {
      const params = new URLSearchParams(window.location.search);
      const raw = (params.get('src') || params.get('utm_source') || '').trim().toLowerCase();
      return sourcePattern.test(raw) ? raw : 'landing_android';
    } catch {
      return 'landing_android';
    }
  }

  function readPreferenceToken(email) {
    try {
      const token = sessionStorage.getItem(preferenceStoragePrefix + email) || '';
      return /^[a-f0-9]{64}$/.test(token) ? token : '';
    } catch {
      return '';
    }
  }

  function storePreferenceToken(email, token) {
    if (!email || !/^[a-f0-9]{64}$/.test(token || '')) return;
    try {
      sessionStorage.setItem(preferenceStoragePrefix + email, token);
    } catch {
      // A preferência continua funcionando até a aba ser fechada.
    }
  }

  function setStatus(message, state) {
    status.textContent = message;
    status.dataset.state = state || '';
  }

  function setPreferenceStatus(message, state) {
    if (!preferenceStatus) return;
    preferenceStatus.textContent = message;
    preferenceStatus.dataset.state = state || '';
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

  function selectChannel(channel) {
    selectedChannel = channel;
    channelButtons.forEach(function (button) {
      const selected = button.dataset.inviteChannel === channel;
      button.setAttribute('aria-pressed', String(selected));
    });
    if (whatsappPanel) whatsappPanel.hidden = channel !== 'whatsapp';
    if (socialPanel) socialPanel.hidden = channel !== 'x' && channel !== 'instagram';
    if (channel === 'x' || channel === 'instagram') {
      if (socialLabel) socialLabel.textContent = `Seu @ do ${channel === 'x' ? 'X' : 'Instagram'}`;
      if (socialHandleInput) {
        socialHandleInput.maxLength = channel === 'x' ? 15 : 30;
        socialHandleInput.value = currentPreference.channel === channel ? currentPreference.handle || '' : '';
      }
    }
  }

  function showSuccess(email, alreadyJoined, groupUrl, token, inviteChannel, socialHandle) {
    form.hidden = true;
    if (privacyNote) privacyNote.hidden = true;
    closedBox.hidden = true;
    preferenceToken = typeof token === 'string' ? token : '';
    currentEmail = email || currentEmail;
    currentPreference = { channel: inviteChannel || null, handle: socialHandle || null };
    storePreferenceToken(currentEmail, preferenceToken);

    const resolvedGroupUrl = typeof groupUrl === 'string' && groupUrl.startsWith('https://')
      ? groupUrl
      : fallbackGroupUrl;
    if (groupLink && resolvedGroupUrl) groupLink.href = resolvedGroupUrl;

    successTitle.textContent = alreadyJoined ? 'Você já está na lista.' : 'Seu lugar está guardado.';
    successCopy.textContent = '';
    successCopy.append(alreadyJoined ? 'O endereço ' : 'Inscrição confirmada para ');
    savedEmailEl.textContent = email;
    successCopy.append(savedEmailEl);
    successCopy.append(alreadyJoined
      ? ' já estava na lista. Nenhum email foi enviado; sua preferência atual aparece abaixo.'
      : '. Escolha WhatsApp, X ou Instagram. Seu email fica cadastrado como alternativa, sem mensagem automática após a inscrição.');

    selectChannel(currentPreference.channel);
    if (currentPreference.channel) {
      setPreferenceStatus('Sua preferência atual está selecionada. Você pode alterá-la quando quiser.', 'saved');
    } else {
      setPreferenceStatus('', '');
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
    if (status.dataset.state === 'error') setStatus('', '');
  });

  async function postWaitlist(payload) {
    if (!supabaseUrl || !publishableKey) throw new Error('configuration_missing');
    const response = await fetch(`${supabaseUrl}/functions/v1/android-beta-waitlist`, {
      method: 'POST',
      headers: { apikey: publishableKey, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    let result;
    try {
      result = await response.json();
    } catch {
      throw new Error('invalid_response');
    }
    return { response, result };
  }

  async function savePreference(channel, handle) {
    if (preferencePending) return;
    if (!preferenceToken) {
      setPreferenceStatus('Atualize a página e inscreva seu e-mail para liberar a escolha do canal.', 'error');
      return;
    }
    if (currentPreference.channel === channel && currentPreference.handle === handle) {
      setPreferenceStatus('Preferência já salva.', 'saved');
      return;
    }

    preferencePending = true;
    channelButtons.forEach(function (button) { button.disabled = true; });
    if (preferenceSubmit) {
      preferenceSubmit.disabled = true;
      preferenceSubmit.textContent = 'Salvando…';
    }
    setPreferenceStatus('Salvando sua preferência.', 'pending');

    try {
      const { response, result } = await postWaitlist({
        action: 'save_preference',
        preferenceToken,
        channel,
        handle,
      });
      if (!response.ok || result.status !== 'saved') throw new Error(result.error || 'save_failed');
      if (typeof result.preferenceToken === 'string') {
        preferenceToken = result.preferenceToken;
        storePreferenceToken(currentEmail, preferenceToken);
      }
      if (typeof result.groupUrl === 'string' && result.groupUrl.startsWith('https://') && groupLink) {
        groupLink.href = result.groupUrl;
      }
      currentPreference = { channel, handle };
      setPreferenceStatus('Preferência salva. Se não conseguir entrar no WhatsApp, escolha X ou Instagram. Nenhum email automático será enviado.', 'saved');
    } catch {
      setPreferenceStatus('Não foi possível salvar agora. Tente novamente em instantes. Seu email permanece cadastrado e nenhum email automático foi enviado.', 'error');
    } finally {
      preferencePending = false;
      channelButtons.forEach(function (button) { button.disabled = false; });
      if (preferenceSubmit) {
        preferenceSubmit.disabled = false;
        preferenceSubmit.textContent = 'Salvar preferência';
      }
    }
  }

  channelButtons.forEach(function (button) {
    button.addEventListener('click', function () {
      const channel = button.dataset.inviteChannel;
      selectChannel(channel);
      if (channel === 'whatsapp') savePreference('whatsapp', null);
      else setPreferenceStatus('', '');
    });
  });

  if (preferenceSubmit && socialHandleInput) {
    preferenceSubmit.addEventListener('click', function () {
      const handle = socialHandleInput.value.trim().replace(/^@/, '');
      const validHandle = selectedChannel === 'x'
        ? /^[A-Za-z0-9_]{1,15}$/.test(handle)
        : selectedChannel === 'instagram'
          && /^[A-Za-z0-9_](?:[A-Za-z0-9._]{0,28}[A-Za-z0-9_])?$/.test(handle)
          && !handle.includes('..');
      if (!validHandle) {
        socialHandleInput.setAttribute('aria-invalid', 'true');
        setPreferenceStatus(`Digite um @ válido do ${selectedChannel === 'x' ? 'X' : 'Instagram'}.`, 'error');
        socialHandleInput.focus();
        return;
      }
      socialHandleInput.removeAttribute('aria-invalid');
      savePreference(selectedChannel, handle);
    });
    socialHandleInput.addEventListener('input', function () {
      socialHandleInput.removeAttribute('aria-invalid');
      if (preferenceStatus?.dataset.state === 'error') setPreferenceStatus('', '');
    });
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
      if (pending) setStatus('Ainda enviando sua inscrição…', 'pending');
    }, 2000);

    try {
      const cachedToken = readPreferenceToken(email);
      const { response, result } = await postWaitlist({
        email,
        source: detectSource(),
        ...(cachedToken ? { preferenceToken: cachedToken } : {}),
      });
      if (response.ok && (result.status === 'joined' || result.status === 'already_joined')) {
        if (result.status === 'already_joined' && typeof result.preferenceToken !== 'string') {
          setStatus('Este email já está inscrito. Para alterar o canal, abra a inscrição no mesmo navegador usado antes. Nenhum email foi enviado.', 'success');
          return;
        }
        showSuccess(
          email,
          result.status === 'already_joined',
          result.groupUrl,
          result.preferenceToken,
          result.inviteChannel,
          result.socialHandle,
        );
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
