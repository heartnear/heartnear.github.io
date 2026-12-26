// Sends the public forms to the support service and reads an answer by its code.
const endpoint = document.querySelector('meta[name="support-endpoint"]').content;
const t = JSON.parse(document.getElementById('strings').textContent);

async function call(body) {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(30000),
  });
  if (response.status === 429) throw new Error('limit');
  if (response.status === 404) throw new Error('missing');
  // A clear refusal: nothing was stored. After anything else we cannot know.
  if (response.status >= 400 && response.status < 500 && response.status !== 408) throw new Error('failed');
  if (!response.ok) throw new Error('unknown');
  return response.json();
}

// The page makes the code. The service stores the same form with the same code only once.
const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('');

for (const form of document.querySelectorAll('form[data-action]')) {
  const { action } = form.dataset;
  let code, contents;

  async function send(fields) {
    const now = JSON.stringify(fields);
    if (!code || now !== contents) [code, contents] = [newCode(), now];
    try {
      const { reference } = await call({ action, language: document.documentElement.lang, ...fields, code });
      if (reference !== code) throw new Error('unknown');
    } catch (error) {
      if (error.message === 'limit') throw error;
      const refused = ['failed', 'missing'].includes(error.message);
      const text = refused ? t.failed : t.unsure.replace('%s', code);
      if (refused) code = undefined;
      throw new Error('shown', { cause: text });
    }
    const sent = t.sent.replace('%s', code);
    code = undefined;
    form.reset();
    return sent;
  }

  async function read(fields) {
    const result = await call({ action, ...fields });
    if (!['received', 'closed'].includes(result?.status)) throw new Error('unknown');
    return result.answer || t[result.status];
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const status = form.querySelector('.status');
    const show = (text, bad) => { status.textContent = text; status.classList.toggle('bad', bad); };
    const fields = Object.fromEntries(new FormData(form)); // before the fields are locked, which leaves them out
    const lock = (locked) => { for (const field of form.elements) field.disabled = locked; };
    lock(true);
    show(action === 'status' ? t.checking : t.sending, false);
    try {
      show(await (action === 'status' ? read(fields) : send(fields)), false);
    } catch (error) {
      show(error.cause || (['limit', 'missing'].includes(error.message) ? t[error.message] : t.unread), true);
    } finally {
      lock(false);
    }
  });
}
