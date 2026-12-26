import { createServer } from 'node:net'
// Stop before launching sibling processes or resetting fixtures under a running suite.
export async function requireFreePorts(ports) {
  for (const port of ports) {
    await new Promise((resolve, reject) => {
      const server = createServer()
      server.once('error', () =>
        reject(Error('Port ' + port + ' jest zajęty lub niedostępny. Sprawdź, czy aplikacja już działa.')),
      )
      server.listen(port, '127.0.0.1', () => server.close(resolve))
    })
  }
}
