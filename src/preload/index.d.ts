import { api } from './index'

declare global {
  interface Window {
    vrigoApi: typeof api
  }
}
