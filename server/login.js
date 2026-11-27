const form = document.querySelector('form')
const error = document.querySelector('#error')
const button = document.querySelector('button')
form.addEventListener('submit', async e => {
  e.preventDefault()
  button.disabled = true
  error.textContent = ''
  try {
    const r = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: document.querySelector('#pw').value }),
    })
    if (r.ok) return location.reload()
    error.textContent = (await r.json()).error
  } catch {
    error.textContent = 'No hay conexión con el servidor'
  }
  button.disabled = false
})
