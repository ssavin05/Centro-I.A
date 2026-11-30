import test from 'node:test';
import assert from 'node:assert/strict';
import {pageHarness, settle} from './helpers/browser.mjs';

const signupValues = {name: 'Ana Rivera', email: 'ana@example.test', password: 'UnaClaveLarga123', 'password-confirm': 'UnaClaveLarga123'};
const signupRedirect = 'https://example.test/Centro-I.A/auth.html?mode=login&flow=signup';

test('registro Usuario guarda la intención inicial y solicita confirmación', async () => {
  let payload;
  const page = pageHarness('auth.js', {client: {auth: {signUp: async value => {payload = value;return {data: {session: null}, error: null};}}}});
  page.set(signupValues);
  await page.submit();
  assert.equal(payload.options.data.account_type, 'user');
  assert.equal(payload.options.data.name, 'Ana Rivera');
  assert.equal(payload.options.emailRedirectTo, signupRedirect);
  assert.match(page.element('availability').textContent, /correo|confirmación/i);
  assert.deepEqual(page.navigations, []);
});

test('registro Empresa conserva el tipo seleccionado', async () => {
  let payload;
  const page = pageHarness('auth.js', {search: '?type=company', client: {auth: {signUp: async value => {payload = value;return {data: {session: {}}, error: null};}}}});
  page.set(signupValues);
  await page.submit();
  assert.equal(payload.options.data.account_type, 'company');
  assert.deepEqual(page.navigations, ['workspace.html']);
});

test('contraseñas distintas impiden el envío y conservan los campos', async () => {
  let sent = false;
  const page = pageHarness('auth.js', {client: {auth: {signUp: async () => {sent = true;}}}});
  page.set({...signupValues, 'password-confirm': 'OtraClaveDistinta'});
  await page.submit();
  assert.equal(sent, false);
  assert.match(page.element('form-error').textContent, /no coinciden/);
  assert.equal(page.element('email').value, signupValues.email);
});

test('inicio de sesión dirige al espacio y oculta campos de registro', async () => {
  const page = pageHarness('auth.js', {search: '?mode=login', client: {auth: {signInWithPassword: async () => ({error: null})}}});
  page.set(signupValues);
  await page.submit();
  assert.equal(page.element('field-name').hidden, true);
  assert.deepEqual(page.navigations, ['workspace.html']);
});

test('fallo del proveedor no presenta éxito y permite corregir la dirección', async () => {
  const page = pageHarness('auth.js', {client: {auth: {signUp: async () => ({error: {code: 'email_address_not_authorized'}})}}});
  page.set(signupValues);
  await page.submit();
  assert.match(page.element('form-error').textContent, /dirección|correo/i);
  assert.equal(page.element('availability').hidden, true);
  assert.equal(page.element('email').disabled, false);
});

test('sesión persistente abre el espacio', async () => {
  const page = pageHarness('auth.js', {client: {auth: {getSession: async () => ({data: {session: {user: {id: 'a'}}}}),getUser:async()=>({data:{user:{id:'a'}},error:null})}}});
  await settle();
  assert.deepEqual(page.navigations, ['workspace.html']);
});

test('doble envío produce una sola petición mientras está pendiente', async () => {
  let calls=0, finish;
  const page=pageHarness('auth.js',{client:{auth:{signUp:()=>{calls++;return new Promise(resolve=>{finish=resolve;});}}}});
  page.set(signupValues);
  const first=page.submit();await settle();
  await page.submit();
  assert.equal(calls,1);assert.equal(page.element('submit-auth').disabled,true);
  finish({data:{session:null},error:null});await first;
  assert.equal(page.element('auth-form').getAttribute('aria-busy'),'false');
  assert.equal(page.element('email').disabled,false);
});

test('credenciales incorrectas no navegan y muestran recuperación', async () => {
  const page=pageHarness('auth.js',{search:'?mode=login',client:{auth:{signInWithPassword:async()=>({error:{code:'invalid_credentials'}})}}});
  page.set(signupValues);await page.submit();
  assert.match(page.element('form-error').textContent,/no son correctos/);
  assert.equal(page.element('recover-link').hidden,false);
  assert.deepEqual(page.navigations,[]);
});

test('recuperación conserva el subdirectorio de GitHub Pages sin afirmar entrega', async () => {
  let redirect;
  const page=pageHarness('auth.js',{search:'?mode=recover',client:{auth:{resetPasswordForEmail:async(email,options)=>{redirect=options.redirectTo;return {error:null};}}}});
  page.set({email:signupValues.email});await page.submit();
  assert.equal(redirect,'https://example.test/Centro-I.A/auth.html?mode=reset');
  assert.equal(page.element('field-password').hidden,true);
  assert.match(page.element('availability').textContent,/Solicitud aceptada/);
  assert.doesNotMatch(page.element('availability').textContent,/entregado|enviado con éxito/);
});

test('fallo de correo no se convierte en una confirmación', async () => {
  const page=pageHarness('auth.js',{search:'?mode=recover',client:{auth:{resetPasswordForEmail:async()=>({error:{code:'email_address_not_authorized'}})}}});
  page.set({email:signupValues.email});await page.submit();
  assert.match(page.element('form-error').textContent,/todavía no permite/);
  assert.equal(page.element('availability').hidden,true);
});

test('una URL reset sin sesión de recuperación no permite cambiar contraseña', async () => {
  let calls=0;
  const page=pageHarness('auth.js',{search:'?mode=reset',client:{auth:{updateUser:async()=>{calls++;}}}});
  page.set(signupValues);await page.submit();
  assert.equal(calls,0);assert.equal(page.element('submit-auth').disabled,true);
  assert.match(page.element('form-error').textContent,/enlace de recuperación/);
});

test('sesión válida de recuperación verifica identidad y guarda una vez', async () => {
  let changed,scope;
  const page=pageHarness('auth.js',{search:'?mode=login',hash:'#type=recovery',client:{auth:{
    getSession:async()=>({data:{session:{user:{id:'a'}}},error:null}),
    getUser:async()=>({data:{user:{id:'a'}},error:null}),
    updateUser:async value=>{changed=value;return {error:null};},
    signOut:async value=>{scope=value.scope;return {error:null};},
  }}});
  await settle();assert.deepEqual(page.navigations,[]);
  page.set(signupValues);await page.submit();
  assert.equal(changed.password,signupValues.password);assert.equal(scope,'global');
  assert.equal(page.element('password').value,'');
  assert.deepEqual(page.navigations,['auth.html?mode=login&notice=password-updated']);
});

test('enlace vencido se explica y abre una nueva solicitud', async () => {
  const page=pageHarness('auth.js',{search:'?mode=reset',hash:'#error=access_denied&error_code=otp_expired'});
  await settle();
  assert.match(page.element('form-error').textContent,/venció/);
  assert.equal(page.element('field-email').hidden,false);
  assert.equal(page.element('field-password').hidden,true);
});

test('una sesión normal no se acepta como recuperación por cambiar la query', async () => {
  const page=pageHarness('auth.js',{search:'?mode=reset',client:{auth:{getSession:async()=>({data:{session:{user:{id:'a'}}},error:null})}}});
  await settle();assert.equal(page.element('submit-auth').disabled,true);
});

test('cerrar sesión mientras se valida recuperación no rehabilita el enlace antiguo', async () => {
  let finish;
  const page=pageHarness('auth.js',{search:'?mode=reset',hash:'#type=recovery',client:{auth:{
    getSession:()=>new Promise(resolve=>{finish=resolve;}),
    getUser:async()=>({data:{user:{id:'a'}},error:null}),
  }}});
  page.authEvent('SIGNED_OUT');finish({data:{session:{user:{id:'a'}}},error:null});await settle();
  assert.equal(page.element('submit-auth').disabled,true);
});

test('otra identidad no puede reutilizar un formulario de recuperación abierto', async () => {
  let calls=0;
  const page=pageHarness('auth.js',{search:'?mode=reset',hash:'#type=recovery',client:{auth:{
    getSession:async()=>({data:{session:{user:{id:'a'}}},error:null}),
    getUser:async()=>({data:{user:{id:'a'}},error:null}),
    updateUser:async()=>{calls++;return {error:null};},
  }}});
  await settle();page.set(signupValues);
  page.authEvent('SIGNED_IN',{user:{id:'b'}});await page.submit();
  assert.equal(calls,0);assert.equal(page.element('password').value,'');
  assert.equal(page.element('submit-auth').disabled,true);
});

test('la identidad verificada al guardar debe coincidir con la del enlace', async () => {
  let calls=0,verifications=0;
  const page=pageHarness('auth.js',{search:'?mode=reset',hash:'#type=recovery',client:{auth:{
    getSession:async()=>({data:{session:{user:{id:'a'}}},error:null}),
    getUser:async()=>({data:{user:{id:++verifications===1?'a':'b'}},error:null}),
    updateUser:async()=>{calls++;return {error:null};},
  }}});
  await settle();page.set(signupValues);await page.submit();
  assert.equal(calls,0);assert.equal(page.element('submit-auth').disabled,true);
});

test('cierre durante la comprobación previa evita enviar el cambio de contraseña', async () => {
  let calls=0,verifications=0,finish;
  const page=pageHarness('auth.js',{search:'?mode=reset',hash:'#type=recovery',client:{auth:{
    getSession:async()=>({data:{session:{user:{id:'a'}}},error:null}),
    getUser:()=>++verifications===1?Promise.resolve({data:{user:{id:'a'}},error:null}):new Promise(resolve=>{finish=resolve;}),
    updateUser:async()=>{calls++;return {error:null};},
  }}});
  await settle();page.set(signupValues);const saving=page.submit();await settle();
  page.authEvent('SIGNED_OUT');finish({data:{user:{id:'a'}},error:null});await saving;
  assert.equal(calls,0);assert.equal(page.element('submit-auth').disabled,true);
});

test('una sesión cacheada rechazada no redirige repetidamente al espacio', async () => {
  const page=pageHarness('auth.js',{search:'?mode=login',client:{auth:{
    getSession:async()=>({data:{session:{user:{id:'a'}}},error:null}),
    getUser:async()=>({data:{user:null},error:{status:401,code:'session_not_found'}}),
  }}});
  await settle();assert.deepEqual(page.navigations,[]);
  assert.equal(page.element('submit-auth').disabled,false);
  assert.match(page.element('form-error').textContent,/sesión/);
});

test('registro bloqueado sale de Procesando y solo ofrece recargar sin duplicar la petición ni aceptar un éxito tardío',async()=>{
 let calls=0,finish;const page=pageHarness('auth.js',{authTimeoutMs:15,client:{auth:{signUp:()=>{calls++;return new Promise(resolve=>finish=resolve);}}}});page.set(signupValues);await page.submit();
 assert.equal(calls,1);assert.equal(page.element('submit-auth').disabled,false);assert.equal(page.element('submit-auth').textContent,'Recargar acceso');assert.match(page.element('form-error').textContent,/pudo haberse procesado/);assert.equal(page.element('auth-form').getAttribute('aria-busy'),'false');
 await page.submit();assert.equal(calls,1);assert.deepEqual(page.navigations,['reload']);finish({data:{session:{}},error:null});await settle();assert.deepEqual(page.navigations,['reload']);assert.equal(page.element('availability').hidden,true);
});
test('inicio de sesión bloqueado termina con una acción de recuperación y conserva el correo sin navegar',async()=>{
 const page=pageHarness('auth.js',{search:'?mode=login',authTimeoutMs:15,client:{auth:{signInWithPassword:()=>new Promise(()=>{})}}});page.set(signupValues);await page.submit();assert.equal(page.element('submit-auth').textContent,'Recargar acceso');assert.equal(page.element('email').value,signupValues.email);assert.deepEqual(page.navigations,[]);assert.equal(page.element('form-error').hidden,false);
});
test('inicialización bloqueada no deja el acceso deshabilitado para siempre',async()=>{
 const page=pageHarness('auth.js',{search:'?mode=login',authTimeoutMs:15,client:{auth:{getSession:()=>new Promise(()=>{})}}});await new Promise(resolve=>setTimeout(resolve,30));assert.equal(page.element('submit-auth').disabled,false);assert.equal(page.element('submit-auth').textContent,'Recargar acceso');await page.submit();assert.deepEqual(page.navigations,['reload']);
});
test('registro aceptado sin sesión abre el paso de confirmar correo y borra ambas contraseñas', async () => {
  const page = pageHarness('auth.js', {client: {auth: {signUp: async () => ({data: {session: null}, error: null})}}});
  page.set(signupValues);
  await page.submit();

  assert.match(page.element('auth-title').textContent, /revisa tu correo/i);
  assert.equal(page.element('availability').hidden, false);
  assert.match(page.element('availability').textContent, /correo|confirmación/i);
  assert.equal(page.element('email').value, signupValues.email);
  assert.equal(page.element('email').disabled, false);
  for (const field of ['password', 'password-confirm']) {
    assert.equal(page.element(field).value, '');
    assert.equal(page.element(field).disabled, true);
  }
  assert.equal(page.element('field-password').hidden, true);
  assert.equal(page.element('field-confirm').hidden, true);
  assert.deepEqual(page.navigations, []);
});

test('login ofrece la confirmación y conserva el correo si el servidor indica que falta verificarlo', async () => {
  const page = pageHarness('auth.js', {search: '?mode=login', client: {auth: {
    signInWithPassword: async () => ({error: {code: 'email_not_confirmed'}}),
    resend() {assert.fail('No se debe solicitar un correo sin una acción explícita');},
  }}});
  await settle();
  assert.equal(page.element('confirm-link').hidden, false);
  page.set(signupValues);
  await page.submit();

  assert.match(page.element('auth-title').textContent, /revisa tu correo/i);
  assert.match(page.element('form-error').textContent, /confirm/i);
  assert.equal(page.element('email').value, signupValues.email);
  assert.equal(page.element('password').value, '');
  assert.deepEqual(page.navigations, []);
});

test('reenviar usa solo el correo y un enlace del proyecto, sin volver a registrar la cuenta', async () => {
  let payload;
  let calls = 0;
  const page = pageHarness('auth.js', {search: '?mode=confirm', client: {auth: {
    resend: async value => {calls++;payload = value;return {data: {}, error: null};},
    signUp() {assert.fail('El reenvío no debe crear una cuenta');},
  }}});
  await settle();
  assert.equal(page.element('field-password').hidden, true);
  await page.submit();
  assert.equal(payload, undefined);
  assert.match(page.element('form-error').textContent, /correo electrónico válido/i);

  page.set({email: '  ana@example.test  ', password: signupValues.password});
  await page.submit();
  assert.deepEqual(JSON.parse(JSON.stringify(payload)), {
    type: 'signup', email: signupValues.email, options: {emailRedirectTo: signupRedirect},
  });
  assert.equal(page.element('availability').hidden, false);
  assert.match(page.element('availability').textContent, /si hay|si existe|si .* pendiente/i);
  assert.doesNotMatch(page.element('availability').textContent, /entregado|enviado con éxito/i);
  assert.deepEqual(page.navigations, []);

  await page.submit();
  assert.equal(calls, 1);
  assert.match(page.element('form-error').textContent, /espera/i);
});

test('un enlace de confirmación de registro vencido ofrece reenviar sin pasar a recuperar contraseña', async () => {
  const page = pageHarness('auth.js', {
    search: '?mode=login&flow=signup', hash: '#error=access_denied&error_code=otp_expired',
  });
  await settle();

  assert.match(page.element('auth-title').textContent, /revisa tu correo/i);
  assert.match(page.element('form-error').textContent, /venció|vencido|expir/i);
  assert.equal(page.element('field-email').hidden, false);
  assert.equal(page.element('field-password').hidden, true);
  assert.deepEqual(page.navigations, []);
});

test('un reenvío pendiente ignora otro envío y una respuesta tardía después del tiempo límite', async () => {
  let calls = 0;
  let finish;
  const page = pageHarness('auth.js', {search: '?mode=confirm', authTimeoutMs: 100, client: {auth: {
    resend() {
      calls++;
      return new Promise(resolve => {finish = resolve;});
    },
  }}});
  page.set({email: signupValues.email});
  const pending = page.submit();
  await settle();
  assert.equal(page.element('submit-auth').disabled, true);
  await page.submit();
  assert.equal(calls, 1);

  await pending;
  assert.equal(page.element('submit-auth').textContent, 'Recargar acceso');
  assert.equal(page.element('auth-form').getAttribute('aria-busy'), 'false');
  assert.equal(page.element('availability').hidden, true);
  finish({error: null});
  await settle();
  assert.equal(page.element('availability').hidden, true);
  assert.deepEqual(page.navigations, []);
});

test('el límite de correos del proveedor indica que hay que esperar y no afirma un reenvío', async () => {
  const page = pageHarness('auth.js', {search: '?mode=confirm', client: {auth: {
    resend: async () => ({error: {status: 429, code: 'over_email_send_rate_limit'}}),
  }}});
  page.set({email: signupValues.email});
  await page.submit();
  assert.match(page.element('form-error').textContent, /límite|espera/i);
  assert.equal(page.element('availability').hidden, true);
  assert.equal(page.element('submit-auth').disabled, false);
});
