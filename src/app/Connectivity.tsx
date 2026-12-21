import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import './pwa.css'

interface InstallEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

function isStandalone() {
  return window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
}

// Workbox generates the worker and precache. Register explicitly so a waiting
// worker activates only after the learner requests it outside a quiz.
export function useConnectivity(quiz: boolean) {
  const [online, setOnline] = useState(navigator.onLine)
  const [offlineReady, setOfflineReady] = useState(false)
  const [updateReady, setUpdateReady] = useState(false)
  const [installing, setInstalling] = useState(false)
  const [installed, setInstalled] = useState(isStandalone)
  const [installEvent, setInstallEvent] = useState<InstallEvent>()
  const [installHint, setInstallHint] = useState(false)
  const [error, setError] = useState('')
  const registration = useRef<ServiceWorkerRegistration>()
  const applying = useRef(false)
  const updateTimer = useRef<number>()
  const quizActive = useRef(quiz)
  useEffect(() => { quizActive.current = quiz }, [quiz])

  useEffect(() => {
    const change = () => setOnline(navigator.onLine)
    window.addEventListener('online', change)
    window.addEventListener('offline', change)
    return () => {
      window.removeEventListener('online', change)
      window.removeEventListener('offline', change)
    }
  }, [])

  useEffect(() => {
    if (import.meta.env.DEV) return
    const media = window.matchMedia('(display-mode: standalone)')
    const prompt = (event: Event) => {
      event.preventDefault()
      setInstallEvent(event as InstallEvent)
    }
    const installedEvent = () => {
      setInstalled(true)
      setInstallEvent(undefined)
      setInstallHint(false)
    }
    const display = () => setInstalled(isStandalone())
    window.addEventListener('beforeinstallprompt', prompt)
    window.addEventListener('appinstalled', installedEvent)
    media.addEventListener('change', display)
    return () => {
      window.removeEventListener('beforeinstallprompt', prompt)
      window.removeEventListener('appinstalled', installedEvent)
      media.removeEventListener('change', display)
    }
  }, [])

  useEffect(() => {
    if (import.meta.env.DEV) return
    if (!('serviceWorker' in navigator)) {
      setError('Offline setup needs HTTPS or a supported browser.')
      return
    }
    const workers = navigator.serviceWorker
    let active = true
    let watching: ServiceWorker | null = null
    let reg: ServiceWorkerRegistration | undefined
    const stateChanged = () => {
      if (!active) return
      setOfflineReady(!!workers.controller)
      setUpdateReady(!!reg?.waiting)
      if (watching?.state === 'redundant' && !workers.controller) {
        setError('Offline setup did not finish. Refresh while online and try again.')
      }
    }
    const updateFound = () => {
      watching?.removeEventListener('statechange', stateChanged)
      watching = reg?.installing ?? null
      watching?.addEventListener('statechange', stateChanged)
      stateChanged()
    }
    const controlChanged = () => {
      stateChanged()
      window.clearTimeout(updateTimer.current)
      if (applying.current) {
        applying.current = false
        if (!quizActive.current) window.location.reload()
        else setUpdateReady(true)
      }
    }
    workers.addEventListener('controllerchange', controlChanged)
    void workers.register('/sw.js', { scope: '/' }).then(result => {
      if (!active) return
      reg = result
      registration.current = result
      result.addEventListener('updatefound', updateFound)
      updateFound()
    }).catch(() => {
      if (active) setError('Offline setup did not finish. Refresh while online and try again.')
    })
    return () => {
      active = false
      window.clearTimeout(updateTimer.current)
      workers.removeEventListener('controllerchange', controlChanged)
      reg?.removeEventListener('updatefound', updateFound)
      watching?.removeEventListener('statechange', stateChanged)
    }
  }, [])

  async function install() {
    if (installed || !offlineReady || quiz) return
    if (!installEvent) {
      setInstallHint(value => !value)
      return
    }
    setInstalling(true)
    try {
      await installEvent.prompt()
      const { outcome } = await installEvent.userChoice
      if (outcome === 'accepted') setInstallHint(false)
      setInstallEvent(undefined)
    } catch {
      setInstallHint(true)
      setInstallEvent(undefined)
    } finally {
      setInstalling(false)
    }
  }

  function applyUpdate() {
    if (quiz || !online || applying.current) return
    const waiting = registration.current?.waiting
    if (!waiting) {
      window.location.reload()
      return
    }
    applying.current = true
    setError('')
    waiting.postMessage({ type: 'SKIP_WAITING' })
    updateTimer.current = window.setTimeout(() => {
      applying.current = false
      setError('The update has not activated. You can keep studying and try again later.')
    }, 8000)
  }

  return {
    online, offlineReady, updateReady, canInstall: !import.meta.env.DEV && !installed && offlineReady && !quiz,
    install, applyUpdate, installing, installHint, updateBlocked: quiz || !online, error,
  }
}

export function Connectivity({
  online, offlineReady, updateReady, canInstall, install, applyUpdate,
  installing, installHint, updateBlocked, error,
}: ReturnType<typeof useConnectivity>) {
  const { t } = useTranslation()
  return <aside aria-label={t('connectivity.ariaLabel')} className="pwa-status">
    <div className="pwa-status-inner">
      <div className="pwa-status-label" role="status">
        <span className={online ? 'pwa-dot' : 'pwa-dot pwa-dot-offline'} />
        <span>{online ? t('connectivity.online') : t('connectivity.offline')}</span>
        <span className="pwa-detail">{offlineReady ? t('connectivity.readyOffline') :
          import.meta.env.DEV ? t('connectivity.devHint') : t('connectivity.preparing')}</span>
      </div>
      <div className="pwa-actions">
        {canInstall && <button className="pwa-action" disabled={installing} onClick={() => void install()}>
          {installing ? t('connectivity.installing') : t('connectivity.install')}
        </button>}
        {updateReady && <button className="pwa-action" disabled={updateBlocked} onClick={applyUpdate}>
          {updateBlocked ? t('connectivity.updateLater') : t('connectivity.updateApp')}
        </button>}
      </div>
      {installHint && canInstall && <p className="pwa-help">
        {t('connectivity.installHint')}
      </p>}
      {error && <p role="alert" className="pwa-help">{error}</p>}
    </div>
  </aside>
}
