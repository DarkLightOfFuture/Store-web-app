import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
    plugins: [react(), tailwindcss()],
    server: {
        proxy: {
            '^/api/(product|review|purchase)/.*': "http://localhost:3002",
            '^/api/(user/|check-auth|register|login|profile).*': "http://localhost:3001",
            '^/images/.*': 'http://localhost:3001'
        }
    },
    esbuild: {
        legalComments: 'none'
    }
})
