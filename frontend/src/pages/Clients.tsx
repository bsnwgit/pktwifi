import { useEffect, useState, useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api, WifiClient } from '../api/client'
import { SIGNAL_COLOR, SignalClass } from '../utils/rf'
import Pagination from '../components/Pagination'
import HelpButton from '../components/HelpButton'

const PAGE_SIZE_DEFAULT = 25
const PAGE_SIZE_OPTIONS = [25, 50, 75, 100]
const SIGNAL_CLASSES: SignalClass[] = ['poor', 'fair', 'good']

function fmtConnected(iso: string | null): string {
  if (!iso) return '—'
  const ms = Date.now() - new Date(iso.includes('T') ? iso : iso.replace(' ', 'T') + 'Z').getTime()
  if (ms < 0) return 'just now'
  const mins = Math.floor(ms / 60000)
  if (mins < 60) return `${mins}m`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ${mins % 60}m`
  return `${Math.floor(hrs / 24)}d ${hrs % 24}h`
}

export default function Clients() {
  const [searchParams, setSearchParams] = useSearchParams()
  const apFilterId   = searchParams.get('access_point_id')
  const apFilterName = searchParams.get('access_point_name')
  const sigParam     = searchParams.get('signal')
  const signalFilter = SIGNAL_CLASSES.find(c => c === sigParam)

  const [clients, setClients]   = useState<WifiClient[]>([])
  const [total, setTotal]       = useState(0)
  const [page, setPage]         = useState(1)
  const [pageSize, setPageSize] = useState(PAGE_SIZE_DEFAULT)
  const [search, setSearch]     = useState('')
  const [loading, setLoading]   = useState(true)

  const load = useCallback((toPage = 1, size = pageSize) => {
    setLoading(true)
    setPage(toPage)
    const filters = {
      access_point_id: apFilterId ? Number(apFilterId) : undefined,
      search: search || undefined,
      signal: signalFilter,
    }
    Promise.all([
      api.getClients({ ...filters, limit: size, offset: (toPage - 1) * size }),
      api.countClients(filters),
    ])
      .then(([rows, countRes]) => { setClients(rows); setTotal(countRes.total) })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [apFilterId, search, signalFilter, pageSize])

  useEffect(() => { load(1) }, [load])

  const changePageSize = (size: number) => {
    setPageSize(size)
    load(1, size)
  }

  const setSignalFilter = (c: SignalClass | null) => {
    const next = new URLSearchParams(searchParams)
    if (c) next.set('signal', c); else next.delete('signal')
    setSearchParams(next)
  }

  const clearApFilter = () => {
    const next = new URLSearchParams(searchParams)
    next.delete('access_point_id')
    next.delete('access_point_name')
    setSearchParams(next)
  }

  if (loading && clients.length === 0) return <div className="text-white">Loading…</div>

  return (
    <div className="space-y-4">
      <div>
        <div className="flex items-center gap-2">
          <h1 className="text-xl font-semibold text-white">Clients</h1>
          <HelpButton title="Clients — How It Works">
            <p>Every station currently or recently associated to a controller, across all bands and APs.</p>
            <p>SSID, signal, and rate columns are blank for controllers polled in a mode that doesn't report per-client RF detail (e.g. UniFi Integration API-key mode) — switch that controller to username/password auth under Settings → Controllers for full detail.</p>
          </HelpButton>
        </div>
        <p className="text-sm text-white mt-0.5">{total.toLocaleString()} client{total === 1 ? '' : 's'}</p>
      </div>

      {/* Filter bar */}
      <div className="flex items-center gap-3 flex-wrap">
        <input
          type="text"
          placeholder="Search hostname, MAC, IP, SSID, band, channel, signal, rate…"
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="text-sm bg-gray-800 border border-gray-700 text-white placeholder-gray-500 rounded-lg px-3 py-1.5 w-64 focus:outline-hidden focus:border-sky-500"
        />
        {apFilterId && (
          <div className="flex items-center gap-1.5 bg-sky-900/30 border border-sky-700/40 rounded-lg px-3 py-1.5 text-xs text-sky-300">
            <span>AP: {apFilterName || `#${apFilterId}`}</span>
            <button onClick={clearApFilter} className="text-sky-500 hover:text-sky-200 ml-1" title="Clear AP filter">✕</button>
          </div>
        )}
        <div className="flex items-center gap-2">
          {SIGNAL_CLASSES.map(c => (
            <button
              key={c}
              onClick={() => setSignalFilter(signalFilter === c ? null : c)}
              aria-pressed={signalFilter === c}
              className="flex items-center gap-1.5 text-xs text-white border px-2.5 py-1.5"
              style={{
                borderColor: signalFilter === c ? SIGNAL_COLOR[c] : 'rgba(255,255,255,.12)',
                background: signalFilter === c ? `${SIGNAL_COLOR[c]}22` : undefined,
              }}
              title={`Show ${c} signal only`}
            >
              <span className="w-1.5 h-1.5 rounded-full" style={{ background: SIGNAL_COLOR[c] }} />
              {c}
            </button>
          ))}
        </div>
        {search && !apFilterId && (
          <button onClick={() => setSearch('')} className="text-xs text-white hover:text-white">Clear</button>
        )}
      </div>

      <div className="flex items-center justify-center gap-6">
        <Pagination page={page} totalPages={Math.max(1, Math.ceil(total / pageSize))} onChange={load} />
        <div className="flex items-center gap-2">
          <label htmlFor="clients-per-page" className="text-xs text-gray-400">Clients per page:</label>
          <select
            id="clients-per-page"
            value={pageSize}
            onChange={e => changePageSize(Number(e.target.value))}
            className="text-sm bg-gray-800 border border-gray-700 text-white rounded-lg px-2 py-1 focus:outline-hidden focus:border-sky-500"
          >
            {PAGE_SIZE_OPTIONS.map(size => (
              <option key={size} value={size}>{size}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="f-tbl-scroll bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-800/50 text-gray-400 text-left">
            <tr>
              <th className="px-4 py-2 font-medium">Client</th>
              <th className="px-4 py-2 font-medium">SSID</th>
              <th className="px-4 py-2 font-medium">Band</th>
              <th className="px-4 py-2 font-medium">Channel</th>
              <th className="px-4 py-2 font-medium">Signal</th>
              <th className="px-4 py-2 font-medium">Rate (tx/rx)</th>
              <th className="px-4 py-2 font-medium">Connected</th>
              <th className="px-4 py-2 font-medium">Last Seen</th>
            </tr>
          </thead>
          <tbody>
            {clients.map(c => (
              <tr
                key={c.id}
                className="border-t border-gray-800"
                style={c.signal_class ? { boxShadow: `inset 3px 0 0 ${SIGNAL_COLOR[c.signal_class]}` } : undefined}
              >
                <td className="px-4 py-2 text-white">{c.hostname || c.mac_address}</td>
                <td className="px-4 py-2 text-gray-300">{c.ssid ?? '—'}</td>
                <td className="px-4 py-2 text-gray-300">{c.band ?? '—'}</td>
                <td className="px-4 py-2 text-gray-300">
                  {c.channel != null ? `ch ${c.channel}${c.channel_width_mhz ? ` @ ${c.channel_width_mhz}MHz` : ''}` : '—'}
                </td>
                <td className="px-4 py-2 text-gray-300" style={c.signal_class ? { color: SIGNAL_COLOR[c.signal_class] } : undefined}>
                  {c.rssi_dbm != null ? `${c.rssi_dbm} dBm` : '—'}{c.snr_db != null ? ` (${c.snr_db.toFixed(0)} dB SNR)` : ''}
                </td>
                <td className="px-4 py-2 text-gray-300">
                  {c.tx_rate_mbps ?? '—'} / {c.rx_rate_mbps ?? '—'} Mbps
                </td>
                <td className="px-4 py-2 text-gray-300">{fmtConnected(c.connected_at)}</td>
                <td className="px-4 py-2 text-gray-500">{c.last_seen}</td>
              </tr>
            ))}
            {clients.length === 0 && (
              <tr><td colSpan={8} className="px-4 py-8 text-center text-gray-500">
                {search || apFilterId || signalFilter ? 'No clients match your filters.' : 'No clients seen yet.'}
              </td></tr>
            )}
          </tbody>
        </table>
        {clients.length > 0 && (
          <div className="px-4 py-2 border-t border-gray-800 text-xs text-gray-500">
            Showing {((page - 1) * pageSize + 1).toLocaleString()}–{((page - 1) * pageSize + clients.length).toLocaleString()} of {total.toLocaleString()} clients
          </div>
        )}
      </div>
    </div>
  )
}
