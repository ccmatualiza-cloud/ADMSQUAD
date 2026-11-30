import { useEffect, useState } from 'react';
import { http } from '../../lib/http-client';

interface Stats { total_users: number; oracle_count: number; sqlserver_count: number; ccm_vpu: number; linx_ativo: number; ativos_total: number; cancelados: number; }
interface VpuItem { razao: string; qtdusers: number; }
interface GrupoItem { grupo: string; total: number; }
interface FaixaItem { faixa: string; total: number; }
interface SistemaItem { sistema: string; total: number; }
interface AtualizItem { data: string; total: number; }
interface VersaoItem { versao: string; total: number; single_system?: number; }
interface StatusItem { status: string; total: number; }

const STATUS_BAR_COLORS: Record<string, string> = {
  '0 - IMPLANTAÇÃO': '#F9A825',
  '1 - PRIMEIRO CONTATO': '#0EA5E9',
  '2 - SMART CLOUD': '#00B0FA',
  '3 - SMART DBA': '#7F77DD',
  '4 - BASE': '#14B8A6',
  '5 - EM CANCELAMENTO': '#F97316',
  '6 - ATIVO': '#1DB954',
  '7 - ATIVO VPU': '#0F6E56',
  '8 - CONSULTA': '#8B5CF6',
  '9 - INATIVO': '#E74C3C',
  'X - ATIVO COMPLEMENTO': '#204294',
};

export default function BiPage({ onBack }: { onBack: () => void }) {
  const [stats, setStats]               = useState<Stats | null>(null);
  const [vpuData, setVpuData]           = useState<VpuItem[]>([]);
  const [gruposData, setGruposData]     = useState<GrupoItem[]>([]);
  const [faixasData, setFaixasData]     = useState<FaixaItem[]>([]);
  const [sistemasData, setSistemasData] = useState<SistemaItem[]>([]);
  const [atualizData, setAtualizData]   = useState<AtualizItem[]>([]);
  const [versoesData, setVersoesData]   = useState<VersaoItem[] | null>(null);
  const [camadasData, setCamadasData]   = useState<VersaoItem[] | null>(null);
  const [statusData, setStatusData]     = useState<StatusItem[] | null>(null);

  useEffect(() => {
    http.get<Stats>('/api/gestao/bi/stats').then(setStats).catch(() => {});
    http.get<VpuItem[]>('/api/gestao/bi/vpu-users').then(setVpuData).catch(() => {});
    http.get<GrupoItem[]>('/api/gestao/bi/grupos-atualizacao').then(setGruposData).catch(() => {});
    http.get<FaixaItem[]>('/api/gestao/bi/faixas-users').then(setFaixasData).catch(() => {});
    http.get<SistemaItem[]>('/api/gestao/bi/sistemas').then(setSistemasData).catch(() => {});
    http.get<AtualizItem[]>('/api/gestao/bi/atualizacoes').then(setAtualizData).catch(() => {});
    http.get<VersaoItem[]>('/api/gestao/bi/versoes').then(setVersoesData).catch(() => setVersoesData([]));
    http.get<VersaoItem[]>('/api/gestao/bi/versoes-camadas').then(setCamadasData).catch(() => setCamadasData([]));
    http.get<StatusItem[]>('/api/gestao/bi/status').then(setStatusData).catch(() => setStatusData([]));
  }, []);

  const KpiCard = ({ label, value, color }: { label: string; value: string; color: string }) => (
    <div style={{ background: '#fff', border: '1px solid var(--ccm-line)', borderRadius: 6, padding: '14px 16px', textAlign: 'center', boxShadow: '0 1px 4px rgba(12,25,33,.06)' }}>
      <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.1em', color: 'var(--ccm-gray-dark)', marginBottom: 6 }}>{label}</div>
      <div style={{ fontSize: 26, fontWeight: 900, color }}>{value}</div>
    </div>
  );

  // VPU horizontal bar chart
  const VpuChart = () => {
    const max = vpuData.length > 0 ? vpuData[0].qtdusers : 1;
    return (
      <div style={{ background: '#fff', border: '1px solid var(--ccm-line)', borderRadius: 8, padding: '16px 18px', boxShadow: '0 1px 4px rgba(12,25,33,.06)', height: '100%', boxSizing: 'border-box' }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--ccm-ink)', marginBottom: 12, textAlign: 'center', textTransform: 'uppercase', letterSpacing: '.08em' }}>Maiores clientes VPU — nº users</div>
        {vpuData.length === 0 ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 200, background: '#F7F8FA', borderRadius: 4 }}>
            <span style={{ fontSize: 12, color: 'var(--ccm-gray-medium)' }}>Carregando...</span>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5, overflowY: 'auto', maxHeight: 440 }}>
            {vpuData.map((d, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div style={{ fontSize: 9, fontWeight: 700, color: 'var(--ccm-ink)', width: 200, textAlign: 'right', flexShrink: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={d.razao}>{d.razao}</div>
                <div style={{ flex: 1, height: 4, background: '#F0F4FA', borderRadius: 99, overflow: 'hidden' }}>
                  <div style={{ width: `${Math.round((d.qtdusers / max) * 100)}%`, height: '100%', background: 'var(--ccm-blue)', borderRadius: 99 }} />
                </div>
                <div style={{ fontSize: 9, fontWeight: 700, color: 'var(--ccm-blue)', width: 34, textAlign: 'left', flexShrink: 0 }}>
                  {d.qtdusers >= 1000 ? `${(d.qtdusers / 1000).toFixed(1)}K` : d.qtdusers}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  // Atualizações line chart
  const AtualizacoesChart = () => {
    const W = 360, H = 160;
    const padT = 12, padR = 8, padB = 36, padL = 30;
    const iW = W - padL - padR;
    const iH = H - padT - padB;
    const n = atualizData.length;
    const maxV = n > 0 ? Math.max(...atualizData.map(d => d.total), 1) : 1;
    const pts = atualizData.map((d, i) => ({
      x: padL + (i / (n > 1 ? n - 1 : 1)) * iW,
      y: padT + iH - (d.total / maxV) * iH,
      data: d.data,
      total: d.total,
    }));
    const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
    const last = pts[pts.length - 1];
    const areaPath = last ? `${linePath} L${last.x} ${padT + iH} L${padL} ${padT + iH} Z` : '';
    const step = Math.max(1, Math.floor(n / 6));
    const gridLines = [0, 0.25, 0.5, 0.75, 1];
    const yLabels = [0, 0.5, 1];
    return (
      <div style={{ background: '#fff', border: '1px solid var(--ccm-line)', borderRadius: 8, padding: '16px 18px', boxShadow: '0 1px 4px rgba(12,25,33,.06)' }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--ccm-ink)', marginBottom: 12, textAlign: 'center', textTransform: 'uppercase', letterSpacing: '.08em' }}>Quantidade de atualizações</div>
        {n === 0 ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 160, background: '#F7F8FA', borderRadius: 4 }}>
            <span style={{ fontSize: 12, color: 'var(--ccm-gray-medium)' }}>Carregando...</span>
          </div>
        ) : (
          <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ overflow: 'visible' }}>
            {gridLines.map((f) => (
              <line key={f} x1={padL} x2={W - padR} y1={padT + iH * (1 - f)} y2={padT + iH * (1 - f)} stroke="#F0F0F0" strokeWidth={1} />
            ))}
            {areaPath && <path d={areaPath} fill="rgba(0,176,250,0.12)" />}
            <path d={linePath} fill="none" stroke="#00B0FA" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            {pts.map((p) => <circle key={p.data} cx={p.x} cy={p.y} r={3} fill="#00B0FA" />)}
            {pts.map((p) => (
              <text key={`v-${p.data}`} x={p.x} y={p.y - 6} textAnchor="middle" fontSize="7" fontWeight="700" fill="#00B0FA">{p.total}</text>
            ))}
            {pts.filter((_p, i) => i % step === 0 || i === n - 1).map((p) => (
              <text key={p.data} x={p.x} y={H - 4} textAnchor="middle" fontSize="7" fill="#9BA4AB">{p.data.substring(0, 5)}</text>
            ))}
            {yLabels.map((f) => (
              <text key={f} x={padL - 4} y={padT + iH * (1 - f) + 3} textAnchor="end" fontSize="8" fill="#9BA4AB">{Math.round(maxV * f)}</text>
            ))}
          </svg>
        )}
      </div>
    );
  };

  // Grupos horizontal bar
  const GruposChart = () => {
    const maxG = gruposData.length > 0 ? gruposData[0].total : 1;
    return (
      <div style={{ background: '#fff', border: '1px solid var(--ccm-line)', borderRadius: 8, padding: '16px 18px', boxShadow: '0 1px 4px rgba(12,25,33,.06)' }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--ccm-ink)', marginBottom: 12, textAlign: 'center', textTransform: 'uppercase', letterSpacing: '.08em' }}>Grupos de atualização</div>
        {gruposData.length === 0 ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 160, background: '#F7F8FA', borderRadius: 4 }}>
            <span style={{ fontSize: 12, color: 'var(--ccm-gray-medium)' }}>Carregando...</span>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            {gruposData.map((d, i) => {
              const BAR_COLORS = ['#7F77DD','#00B0FA','#1DB954','#F9A825','#E74C3C','#204294','#25D366','#F97316','#0EA5E9','#8B5CF6','#EC4899','#14B8A6'];
              const color = BAR_COLORS[i % BAR_COLORS.length];
              return (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <div style={{ fontSize: 9, fontWeight: 700, color: 'var(--ccm-gray-dark)', width: 60, textAlign: 'right', flexShrink: 0 }}>{d.grupo}</div>
                  <div style={{ flex: 1, height: 16, background: '#F0F4FA', borderRadius: 99, overflow: 'hidden' }}>
                    <div style={{ width: `${Math.round((d.total / maxG) * 100)}%`, height: '100%', background: color, borderRadius: 99 }} />
                  </div>
                  <div style={{ fontSize: 10, fontWeight: 700, color: '#1a2e3e', width: 30, flexShrink: 0 }}>{d.total}</div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  // Sistemas donut chart
  const SistemasChart = () => {
    const COLORS = ['#00B0FA','#204294','#7F77DD','#1DB954','#F9A825','#E74C3C','#25D366','#F97316','#0EA5E9','#8B5CF6','#EC4899','#14B8A6'];
    const total = sistemasData.reduce((s, d) => s + d.total, 0);
    const SIZE = 150;
    const cx = SIZE / 2, cy = SIZE / 2, r = SIZE / 2 - 8, ri = r * 0.52;
    let cumul = -Math.PI / 2;
    const slices = sistemasData.map((d, i) => {
      const angle = (d.total / (total || 1)) * 2 * Math.PI;
      const startA = cumul;
      cumul += angle;
      const endA = cumul;
      const x1 = cx + r * Math.cos(startA), y1 = cy + r * Math.sin(startA);
      const x2 = cx + r * Math.cos(endA),   y2 = cy + r * Math.sin(endA);
      const xi1 = cx + ri * Math.cos(startA), yi1 = cy + ri * Math.sin(startA);
      const xi2 = cx + ri * Math.cos(endA),   yi2 = cy + ri * Math.sin(endA);
      const large = angle > Math.PI ? 1 : 0;
      const path = `M${xi1} ${yi1} L${x1} ${y1} A${r} ${r} 0 ${large} 1 ${x2} ${y2} L${xi2} ${yi2} A${ri} ${ri} 0 ${large} 0 ${xi1} ${yi1} Z`;
      const pct = Math.round((d.total / (total || 1)) * 100);
      return { ...d, path, color: COLORS[i % COLORS.length], pct };
    });
    return (
      <div style={{ background: '#fff', border: '1px solid var(--ccm-line)', borderRadius: 8, padding: '16px 18px', boxShadow: '0 1px 4px rgba(12,25,33,.06)' }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--ccm-ink)', marginBottom: 12, textAlign: 'center', textTransform: 'uppercase', letterSpacing: '.08em' }}>Nº clientes / sistemas</div>
        {sistemasData.length === 0 ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 160, background: '#F7F8FA', borderRadius: 4 }}>
            <span style={{ fontSize: 12, color: 'var(--ccm-gray-medium)' }}>Carregando...</span>
          </div>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} style={{ flexShrink: 0 }}>
              {slices.map((s, i) => <path key={i} d={s.path} fill={s.color} stroke="#fff" strokeWidth={1.5} />)}
              <text x={cx} y={cy - 6} textAnchor="middle" fontSize="11" fontWeight="700" fill="#1a2e3e">{total}</text>
              <text x={cx} y={cy + 10} textAnchor="middle" fontSize="8" fill="#9BA4AB">clientes</text>
            </svg>
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 5, overflowY: 'auto', maxHeight: 160 }}>
              {slices.map((s, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <div style={{ width: 10, height: 10, borderRadius: 2, background: s.color, flexShrink: 0 }} />
                  <div style={{ fontSize: 10, color: 'var(--ccm-gray-dark)', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.sistema}</div>
                  <div style={{ fontSize: 10, fontWeight: 700, color: s.color, flexShrink: 0 }}>{s.total}</div>
                  <div style={{ fontSize: 9, color: 'var(--ccm-gray-medium)', flexShrink: 0 }}>({s.pct}%)</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  };

  // Faixas horizontal bar
  const FaixasChart = () => {
    const maxF = faixasData.length > 0 ? Math.max(...faixasData.map(d => d.total)) : 1;
    return (
      <div style={{ background: '#fff', border: '1px solid var(--ccm-line)', borderRadius: 8, padding: '16px 18px', boxShadow: '0 1px 4px rgba(12,25,33,.06)' }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--ccm-ink)', marginBottom: 16, textAlign: 'center', textTransform: 'uppercase', letterSpacing: '.08em' }}>Grupos por quantidade de users</div>
        {faixasData.length === 0 ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 160, background: '#F7F8FA', borderRadius: 4 }}>
            <span style={{ fontSize: 12, color: 'var(--ccm-gray-medium)' }}>Carregando...</span>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {faixasData.map((d, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--ccm-gray-dark)', width: 65, textAlign: 'right', flexShrink: 0 }}>{d.faixa}</div>
                <div style={{ flex: 1, height: 22, background: '#EBF5FB', borderRadius: 4, overflow: 'hidden' }}>
                  <div style={{ width: `${Math.round((d.total / maxF) * 100)}%`, height: '100%', background: '#00B0FA', borderRadius: 4, display: 'flex', alignItems: 'center', paddingLeft: 8 }}>
                    {d.total > 0 && <span style={{ fontSize: 10, fontWeight: 700, color: '#fff', whiteSpace: 'nowrap' }}>{d.total}</span>}
                  </div>
                </div>
                <div style={{ fontSize: 10, fontWeight: 700, color: '#00B0FA', width: 28, flexShrink: 0 }}>{d.total === 0 ? '0' : ''}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  // Versões (Ver.At) — vertical column chart; HIGHLIGHT_VERSION bar in green
  const HIGHLIGHT_VERSION = '3.01';
  const HIGHLIGHT_COLOR = '#1DB954';
  const VersoesChart = ({ title, source, highlight }: { title: string; source: VersaoItem[] | null; highlight?: string }) => {
    const data = source ?? [];
    const total = data.reduce((s, d) => s + d.total, 0);
    const maxV = data.length > 0 ? Math.max(...data.map(d => d.total), 1) : 1;
    const BAR_AREA = 180;
    return (
      <div style={{ background: '#fff', border: '1px solid var(--ccm-line)', borderRadius: 8, padding: '16px 18px', boxShadow: '0 1px 4px rgba(12,25,33,.06)' }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--ccm-ink)', marginBottom: 4, textAlign: 'center', textTransform: 'uppercase', letterSpacing: '.08em' }}>{title}</div>
        <div style={{ fontSize: 10, color: 'var(--ccm-gray-medium)', marginBottom: 14, textAlign: 'center' }}>
          Status 6 - Ativo, 4 - Base e 7 - Ativo VPU{total > 0 ? ` — ${total.toLocaleString('pt-BR')} clientes` : ''}
        </div>
        {source === null || data.length === 0 ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 160, background: '#F7F8FA', borderRadius: 4 }}>
            <span style={{ fontSize: 12, color: 'var(--ccm-gray-medium)' }}>{source === null ? 'Carregando...' : 'Nenhum dado encontrado'}</span>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, minWidth: data.length * 52, paddingTop: 4 }}>
              {data.map(d => {
                const pct = Math.round((d.total / (total || 1)) * 100);
                const h = Math.max(2, Math.round((d.total / maxV) * BAR_AREA));
                const semVersao = d.versao === 'SEM VERSÃO';
                const destaque = highlight !== undefined && d.versao.trim() === highlight;
                return (
                  <div key={d.versao} title={`${d.versao}: ${d.total} clientes (${pct}%)${destaque && d.single_system !== undefined ? ` — ${d.single_system} com 1 sistema` : ''}`}
                    style={{ flex: '1 1 0', minWidth: 44, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                    <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--ccm-ink)' }}>{d.total}</div>
                    <div style={{ fontSize: 9, color: 'var(--ccm-gray-medium)', marginBottom: 3 }}>{pct}%</div>
                    {destaque && d.single_system !== undefined && h < 30 && (
                      <div style={{ fontSize: 9, fontWeight: 700, color: HIGHLIGHT_COLOR, marginBottom: 2 }}>{d.single_system} c/ 1 sist.</div>
                    )}
                    <div style={{ width: '70%', maxWidth: 48, height: h, background: destaque ? HIGHLIGHT_COLOR : semVersao ? '#C3C3C3' : 'var(--ccm-blue)', borderRadius: '3px 3px 0 0', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-start', paddingTop: 4, color: '#fff', overflow: 'hidden' }}>
                      {destaque && d.single_system !== undefined && h >= 30 && (
                        <>
                          <span style={{ fontSize: 12, fontWeight: 700, lineHeight: 1 }}>{d.single_system}</span>
                          <span style={{ fontSize: 8, fontWeight: 700, lineHeight: 1.2, textTransform: 'uppercase', textAlign: 'center' }}>1 sist.</span>
                        </>
                      )}
                    </div>
                    <div style={{ width: '100%', borderTop: '1px solid var(--ccm-line)', marginTop: 0, paddingTop: 5, fontSize: 9, fontWeight: 700, color: 'var(--ccm-gray-dark)', textAlign: 'center', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.versao}</div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  };

  // Status — horizontal bars, one color per status
  const StatusChart = () => {
    const data = statusData ?? [];
    const total = data.reduce((s, d) => s + d.total, 0);
    const maxS = data.length > 0 ? Math.max(...data.map(d => d.total), 1) : 1;
    return (
      <div style={{ background: '#fff', border: '1px solid var(--ccm-line)', borderRadius: 8, padding: '16px 18px', boxShadow: '0 1px 4px rgba(12,25,33,.06)' }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--ccm-ink)', marginBottom: 4, textAlign: 'center', textTransform: 'uppercase', letterSpacing: '.08em' }}>Clientes por status</div>
        <div style={{ fontSize: 10, color: 'var(--ccm-gray-medium)', marginBottom: 14, textAlign: 'center' }}>
          Todos os status{total > 0 ? ` — ${total.toLocaleString('pt-BR')} clientes` : ''}
        </div>
        {statusData === null || data.length === 0 ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 160, background: '#F7F8FA', borderRadius: 4 }}>
            <span style={{ fontSize: 12, color: 'var(--ccm-gray-medium)' }}>{statusData === null ? 'Carregando...' : 'Nenhum dado encontrado'}</span>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {data.map(d => {
              const pct = Math.round((d.total / (total || 1)) * 100);
              const color = STATUS_BAR_COLORS[d.status] ?? '#C3C3C3';
              return (
                <div key={d.status} title={`${d.status}: ${d.total} clientes (${pct}%)`} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <div style={{ fontSize: 9, fontWeight: 700, color: 'var(--ccm-gray-dark)', width: 130, textAlign: 'right', flexShrink: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.status}</div>
                  <div style={{ flex: 1, height: 14, background: '#F0F4FA', borderRadius: 99, overflow: 'hidden' }}>
                    <div style={{ width: `${Math.max(1, Math.round((d.total / maxS) * 100))}%`, height: '100%', background: color, borderRadius: 99 }} />
                  </div>
                  <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--ccm-ink)', width: 34, textAlign: 'right', flexShrink: 0 }}>{d.total.toLocaleString('pt-BR')}</div>
                  <div style={{ fontSize: 9, color: 'var(--ccm-gray-medium)', width: 32, flexShrink: 0 }}>({pct}%)</div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const v = (n: number | null | undefined) => (n != null) ? n.toLocaleString('pt-BR') : '…';

  return (
    <div>
      {/* Breadcrumb */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
        <button onClick={onBack} style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: 'var(--ccm-blue)', fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.1em' }}>
          <i className="bi bi-arrow-left me-1" />Gestão
        </button>
        <span style={{ color: 'var(--ccm-gray-medium)', fontSize: 12 }}>/</span>
        <span style={{ color: 'var(--ccm-gray-dark)', fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.1em' }}>B.I. — Estatísticas de Squad</span>
      </div>

      {/* KPI Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 10, marginBottom: 20, marginTop: 16 }}>
        <KpiCard label="Total de Users"  value={v(stats?.total_users)}    color="var(--ccm-blue)" />
        <KpiCard label="Clientes Ativos" value={v(stats?.ativos_total)}     color="#1DB954"         />
        <KpiCard label="Cancelados"      value={v(stats?.cancelados)}       color="#E74C3C"         />
        <KpiCard label="Clientes LINX VPU" value={v(stats?.linx_ativo)}      color="#7F77DD"         />
        <KpiCard label="Clientes CCM VPU"   value={v(stats?.ccm_vpu)}         color="var(--ccm-blue)" />
        <KpiCard label="Oracle"          value={v(stats?.oracle_count)}    color="#CC0000"         />
        <KpiCard label="SQL Server"      value={v(stats?.sqlserver_count)} color="#F9A825"         />
      </div>

      {/* Charts layout */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gridTemplateRows: 'auto auto', gap: 14 }}>
        <div style={{ gridRow: '1 / 3' }}><VpuChart /></div>
        <AtualizacoesChart />
        <SistemasChart />
        <GruposChart />
        <FaixasChart />
        <div style={{ gridColumn: '1 / -1', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 14 }}>
          <VersoesChart title="Versão do Atualizador" source={versoesData} highlight={HIGHLIGHT_VERSION} />
          <VersoesChart title="Versão 2 e 3 Camadas" source={camadasData} />
          <StatusChart />
        </div>
      </div>
    </div>
  );
}
