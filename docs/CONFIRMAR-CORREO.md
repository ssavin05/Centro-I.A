# Confirmar el correo de una cuenta

Al crear una cuenta que requiere confirmación, Centro I.A. abre **Revisa tu correo**. Este paso muestra la dirección ingresada y permite corregirla para pedir un enlace de una cuenta pendiente. Si registraste otra dirección por error, usa **Volver al registro** para crear la cuenta con el correo correcto. Cuando confirmes el correo, pulsa **Ya confirmé mi correo** o vuelve desde el enlace recibido.

Desde **Iniciar sesión** también puedes abrir **Reenviar confirmación**. Si Supabase indica que falta confirmar el correo o que caducó su enlace, la app te lleva al mismo paso. Después de una solicitud aceptada, el formulario espera un minuto antes de permitir otro envío a la misma dirección en esa página. Supabase aplica sus propios límites de envío.

## Habilitar la entrega a usuarios

El correo predeterminado de Supabase está limitado a direcciones del equipo del proyecto. Para que el registro público y la recuperación lleguen a otros destinatarios, conecta un proveedor SMTP con un remitente verificado. Brevo ofrece un plan gratuito para un piloto. Resend admite una configuración con un dominio que controles. [Correo de Supabase](https://supabase.com/docs/guides/auth/auth-smtp) · [Plan de Brevo](https://help.brevo.com/hc/en-us/articles/208589409-About-Brevo-s-pricing-plans) · [Resend con Supabase](https://resend.com/docs/send-with-supabase-smtp)

1. En el proveedor, verifica el remitente y obtén el servidor, puerto, usuario y clave SMTP. Comprueba que el proveedor habilitó los envíos transaccionales.
2. En **Authentication → Emails → SMTP Settings** de Supabase, activa el SMTP personalizado e ingresa esos datos junto con el nombre **Centro I.A.**. Guarda la clave en ese panel.
3. En **Authentication → URL Configuration**, comprueba que la URL del sitio apunte a GitHub Pages y permita los enlaces a `auth.html`. Conserva la confirmación de correo.
4. Si tu proveedor ofrece seguimiento de clics, desactívalo para estos mensajes. El enlace debe abrir la URL de confirmación de Supabase. [Preparar Supabase para producción](https://supabase.com/docs/guides/deployment/going-into-prod)

## Verificar la entrega

Usa una dirección de prueba que controles y que no pertenezca al equipo en un entorno autorizado. Registra la cuenta, comprueba que recibes el correo, abre el enlace y verifica que llegas a tu perfil. Comprueba el reenvío y la recuperación en la misma dirección de prueba. Los mensajes **Solicitud recibida** y **Revisa tu correo** orientan al usuario después de una respuesta de Auth. La entrega se verifica en la bandeja de entrada.
