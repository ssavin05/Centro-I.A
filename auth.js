import {supabase} from './supabase-client.js';
import {authDeadline} from './auth-request.js';
import {validateName, validateEmail, validatePassword, authErrorMessage} from './account-rules.js';

const $ = id => document.getElementById(id);
const form = $('auth-form'), submit = $('submit-auth');
const query = new URLSearchParams(location.search);
const fragment = new URLSearchParams(location.hash.slice(1));
const recoveryIntent = query.get('mode') === 'reset' || fragment.get('type') === 'recovery';
const pageMode = query.get('mode');
let mode = recoveryIntent ? 'reset' : ['login', 'recover', 'confirm'].includes(pageMode) ? pageMode : 'register';
const confirmationRedirect = new URL('auth.html?mode=login&flow=signup', location.href).href;
let lastConfirmationRequest = null;
let busy = false, ready = false, recoverySession = false, needsReload = false;
let sessionVersion = 0, recoveryUserId = null;
const modes = {
  register: ['Crea tu cuenta', 'Elige cómo quieres comenzar en Centro I.A.', 'Crear mi cuenta'],
  login: ['Qué gusto verte de nuevo.', 'Entra a tu espacio de Centro I.A.', 'Iniciar sesión'],
  confirm: ['Revisa tu correo', 'Abre el enlace de Centro I.A. para confirmar tu cuenta. Si no aparece, revisa la carpeta de spam.', 'Reenviar confirmación'],
  recover: ['Recupera tu acceso', 'Escribe el correo de tu cuenta para solicitar un enlace seguro.', 'Enviar enlace'],
  reset: ['Elige una nueva contraseña', 'Guárdala en un lugar seguro y úsala para tu próximo acceso.', 'Guardar contraseña'],
};

function setError(message, field) {
  $('form-error').textContent = message;
  $('form-error').hidden = !message;
  if (field) {$(field).setAttribute('aria-invalid', 'true');$(field).focus();}
  else if(message) $('form-error').focus();
}
function setNotice(message) {
  $('availability').textContent = message;
  $('availability').hidden = !message;
  if(message) $('availability').focus();
}
function showConfirmation() {
  mode = 'confirm';
  $('name').value = '';
  $('password').value = '';
  $('password-confirm').value = '';
  renderMode();
}
function invalidateRecovery() {
  sessionVersion++;
  recoverySession = false;
  recoveryUserId = null;
  $('password').value = '';
  $('password-confirm').value = '';
  setError('La sesión de recuperación cambió o terminó. Solicita un nuevo enlace para continuar.');
  renderMode();
}
function renderMode() {
  const [title, description, action] = modes[mode];
  $('auth-title').textContent = title;
  $('auth-description').textContent = description;
  document.title = title + ' · Centro I.A.';
  document.body.dataset.authMode = mode;
  const needsPassword = ['register', 'login', 'reset'].includes(mode);
  for (const [id, visible] of [
    ['field-name', mode === 'register'], ['account-type', mode === 'register'],
    ['field-email', mode !== 'reset'], ['field-password', needsPassword],
    ['field-confirm', mode === 'register' || mode === 'reset'], ['recover-link', mode === 'login'],
    ['confirm-link', mode === 'login'],
  ]) $(id).hidden = !visible;
  for (const id of ['name', 'email', 'password', 'password-confirm']) {
    const visible = id === 'name' ? mode === 'register' : id === 'email' ? mode !== 'reset'
      : id === 'password' ? needsPassword : mode === 'register' || mode === 'reset';
    $(id).required = visible;
    $(id).disabled = !visible || busy || needsReload;
  }
  $('password').autocomplete = mode === 'login' ? 'current-password' : 'new-password';
  $('password-guidance').textContent = mode === 'login' ? '' : 'De 10 a 128 caracteres';
  $('account-type').disabled=busy||needsReload;
  submit.textContent = busy ? 'Procesando…' : needsReload ? 'Recargar acceso' : action;
  submit.disabled = busy || !ready || (mode === 'reset' && !recoverySession && !needsReload);
  form.setAttribute('aria-busy', String(busy));
  for (const tab of ['login', 'register']) {
    $('tab-' + tab).classList.toggle('active', mode === tab);
    if (mode === tab) $('tab-' + tab).setAttribute('aria-current', 'page');
    else $('tab-' + tab).removeAttribute('aria-current');
  }
  if (mode === 'confirm') {
    $('auth-alternate').innerHTML = '<a href="auth.html?mode=login">Ya confirmé mi correo</a> · <a href="auth.html?mode=register">Volver al registro</a>';
  } else {
    $('auth-alternate').innerHTML = mode === 'register'
      ? '¿Ya tienes una cuenta? <a href="auth.html?mode=login">Inicia sesión</a>'
      : '¿Necesitas una cuenta? <a href="auth.html?mode=register">Crear cuenta</a>';
  }
}
for (const button of document.querySelectorAll('[data-reveal]')) {
  button.addEventListener('click', () => {
    const input = $(button.dataset.reveal), show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    button.textContent = show ? 'Ocultar' : 'Mostrar';
    button.setAttribute('aria-label', (show ? 'Ocultar' : 'Mostrar') + ' ' + (input.id === 'password-confirm' ? 'confirmación de contraseña' : 'contraseña'));
    button.setAttribute('aria-pressed', String(show));
  });
}
for (const id of ['name', 'email', 'password', 'password-confirm']) {
  $(id).addEventListener('input', () => $(id).removeAttribute('aria-invalid'));
}
$('confirm-link').addEventListener('click', event => {
  if (busy || needsReload) return;
  event.preventDefault();
  history.replaceState(null, '', 'auth.html?mode=confirm');
  setError('');
  setNotice('');
  showConfirmation();
  $('auth-title').focus();
});
if (query.get('type') === 'company') form.querySelector('input[name="accountType"][value="company"]').checked = true;
renderMode();
if (!supabase) {
  needsReload=true;ready=true;
  setError('No pudimos cargar el servicio de acceso. Revisa tu conexión y pulsa Recargar acceso.');renderMode();
} else {
  // Keep synchronous: awaiting Auth in this callback can lock the SDK.
  supabase.auth.onAuthStateChange((event, session) => {
    if (needsReload) return;
    if (event === 'PASSWORD_RECOVERY' && session?.user?.id) {
      mode = 'reset';recoveryUserId = session.user.id;recoverySession = true;setError('');renderMode();
    } else if (event === 'SIGNED_OUT' && mode === 'reset') {
      invalidateRecovery();
    } else if (event === 'SIGNED_IN' && mode === 'reset' && recoveryUserId && session?.user?.id !== recoveryUserId) {
      invalidateRecovery();
    }
  });
  initialize();
}
async function initialize() {
  const version = sessionVersion;
  try {
    const {data, error} = await authDeadline(()=>supabase.auth.getSession());
    if (version !== sessionVersion) return;
    if (error) throw error;
    if (fragment.has('error') || fragment.has('error_code') || query.has('error') || query.has('error_code')) {
      const code = fragment.get('error_code') || query.get('error_code') || fragment.get('error') || query.get('error');
      if (query.get('flow') === 'signup' || (pageMode === 'login' && !recoveryIntent) || mode === 'confirm') {
        history.replaceState(null, '', 'auth.html?mode=confirm');
        showConfirmation();
        setError(code === 'otp_expired'
          ? 'El enlace de confirmación venció o ya se utilizó. Si tu cuenta sigue pendiente, solicita otro.'
          : 'No se pudo confirmar el correo con ese enlace. Puedes solicitar uno nuevo.');
      } else {
        mode = 'recover';
        history.replaceState(null, '', 'auth.html?mode=recover');
        setError(authErrorMessage({code}));
      }
    } else if (mode === 'reset') {
      if (data.session && (recoverySession || fragment.get('type') === 'recovery')) {
        const {data: verified, error: verifyError} = await authDeadline(()=>supabase.auth.getUser());
        if (version !== sessionVersion) return;
        if (verifyError || !verified.user) throw verifyError || {code: 'session_not_found'};
        if (verified.user.id !== data.session.user?.id) throw {code: 'session_not_found'};
        recoveryUserId = verified.user.id;
        recoverySession = true;
      } else setError('Abre el enlace de recuperación de tu correo. Si venció, solicita uno nuevo.');
    } else if (data.session && mode !== 'recover') {
      const {data: verified, error: verifyError} = await authDeadline(()=>supabase.auth.getUser());
      if (version !== sessionVersion) return;
      if (verifyError || !verified.user) throw verifyError || {code:'session_not_found'};
      location.replace('workspace.html');
    }
    if (query.get('notice') === 'password-updated') setNotice('Contraseña actualizada. Inicia sesión con tu nueva contraseña.');
    ready = true;
  } catch (error) {
    if (version !== sessionVersion) return;
    setError(authErrorMessage(error));
    if(error?.code==='auth_timeout'){needsReload=true;ready=true;}else ready = mode !== 'reset';
  }
  renderMode();
}
form.addEventListener('submit', async event => {
  event.preventDefault();
  if(needsReload&&!busy){location.reload();return;}
  if (busy || !ready || !supabase || (mode === 'reset' && !recoverySession)) return;
  setError('');setNotice('');
  for (const id of ['name', 'email', 'password', 'password-confirm']) $(id).removeAttribute('aria-invalid');
  const email = $('email').value.trim(), password = $('password').value;
  const name = $('name').value.trim(), accountType = form.elements.accountType.value;
  if (mode !== 'reset' && validateEmail(email)) return setError(validateEmail(email), 'email');
  if (mode === 'register' && validateName(name)) return setError(validateName(name), 'name');
  if (mode === 'register' && !['user', 'company'].includes(accountType)) return setError('Selecciona Usuario o Empresa.');
  if (mode === 'register' || mode === 'reset') {
    const invalid = validatePassword(password, $('password-confirm').value);
    if (invalid) return setError(invalid, 'password-confirm');
  } else if (mode === 'login' && !password) return setError('Escribe tu contraseña.', 'password');
  const emailKey = email.toLowerCase();
  if (mode === 'confirm' && lastConfirmationRequest?.email === emailKey && Date.now() - lastConfirmationRequest.at < 60000) {
    return setError('Espera un minuto desde la última solicitud antes de pedir otro enlace.');
  }
  busy = true;
  renderMode();
  const version = sessionVersion;
  try {
    if (mode === 'register') {
      const {data, error} = await authDeadline(()=>supabase.auth.signUp({email, password, options: {
        data: {name, account_type:accountType},
        emailRedirectTo: confirmationRedirect,
      }}));
      if (error) throw error;
      if (data.session) {location.assign('workspace.html');return;}
      lastConfirmationRequest = {email: emailKey, at: Date.now()};
      history.replaceState(null, '', 'auth.html?mode=confirm');
      showConfirmation();
      setNotice('Si hay una confirmación pendiente, busca el enlace para confirmar tu cuenta antes de iniciar sesión.');
    } else if (mode === 'login') {
      const {error} = await authDeadline(()=>supabase.auth.signInWithPassword({email, password}));
      if (error?.code === 'email_not_confirmed' || error?.message === 'Email not confirmed') {
        history.replaceState(null, '', 'auth.html?mode=confirm');
        showConfirmation();
        setError(authErrorMessage(error));
        return;
      }
      if (error) throw error;
      location.assign('workspace.html');
    } else if (mode === 'confirm') {
      const {error} = await authDeadline(() => supabase.auth.resend({
        type: 'signup', email, options: {emailRedirectTo: confirmationRedirect},
      }));
      if (error) throw error;
      lastConfirmationRequest = {email: emailKey, at: Date.now()};
      setNotice('Solicitud recibida. Si hay una confirmación pendiente, revisa tu correo y spam.');
    } else if (mode === 'recover') {
      const {error} = await authDeadline(()=>supabase.auth.resetPasswordForEmail(email, {
        redirectTo: new URL('auth.html?mode=reset', location.href).href,
      }));
      if (error) throw error;
      setNotice('Solicitud aceptada. Si existe una cuenta con este correo, podrás recibir un enlace de recuperación. Revisa también spam.');
    } else {
      const {data, error: verifyError} = await authDeadline(()=>supabase.auth.getUser());
      if (version !== sessionVersion) return;
      if (verifyError || !data.user) throw verifyError || {code: 'session_not_found'};
      if (data.user.id !== recoveryUserId) {invalidateRecovery();return;}
      const {error} = await authDeadline(()=>supabase.auth.updateUser({password}));
      if (version !== sessionVersion) return;
      if (error) throw error;
      recoverySession = false;$('password').value = '';$('password-confirm').value = '';
      const {error: signOutError} = await authDeadline(()=>supabase.auth.signOut({scope: 'global'}));
      if (signOutError) setNotice('Contraseña actualizada. No se pudo cerrar la sesión; entra a tu espacio para volver a comprobar el acceso.');
      else location.replace('auth.html?mode=login&notice=password-updated');
    }
  } catch (error) {
    if (version === sessionVersion) {
      if (error?.code === 'auth_timeout') {
        needsReload = true;
        ready = true;
        sessionVersion++;
      }
      setError(authErrorMessage(error));
    }
  } finally {
    busy = false;
    renderMode();
  }
});
