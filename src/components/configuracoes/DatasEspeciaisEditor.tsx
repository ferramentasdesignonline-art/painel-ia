"use client"

import { useMemo, useState } from "react"
import { CalendarOff, Plus, Trash2 } from "lucide-react"
import {
  type DataEspecial,
  type TipoDataEspecial,
  formatPeriodo,
  hojeSaoPaulo,
  proximosFeriados,
} from "@/lib/ia/datas-especiais"

interface Props {
  value: DataEspecial[]
  onChange: (next: DataEspecial[]) => void
}

const novoId = () => `de-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`

function fmtCurta(iso: string) {
  const [, m, d] = iso.split("-")
  return `${d}/${m}`
}

export function DatasEspeciaisEditor({ value, onChange }: Props) {
  const hoje = hojeSaoPaulo()
  const [inicio, setInicio] = useState("")
  const [fim, setFim] = useState("")
  const [tipo, setTipo] = useState<TipoDataEspecial>("fechado")
  const [hIni, setHIni] = useState("08:00")
  const [hFim, setHFim] = useState("12:00")
  const [motivo, setMotivo] = useState("")
  const [erro, setErro] = useState("")

  const vigentes = useMemo(() => value.filter((d) => d.fim >= hoje), [value, hoje])
  const sugestoes = useMemo(
    () => proximosFeriados(hoje, 8).filter((f) => !value.some((d) => d.inicio === f.inicio && d.fim === f.fim)),
    [hoje, value]
  )

  const ordenar = (lista: DataEspecial[]) =>
    [...lista].sort((a, b) => (a.inicio === b.inicio ? a.fim.localeCompare(b.fim) : a.inicio.localeCompare(b.inicio)))

  const adicionar = () => {
    setErro("")
    if (!inicio) return setErro("Informe a data de início.")
    const fimReal = fim || inicio
    if (fimReal < inicio) return setErro("A data final não pode ser antes da inicial.")
    if (fimReal < hoje) return setErro("Esse período já passou.")
    if (tipo === "horario_especial" && (!hIni || !hFim || hFim <= hIni))
      return setErro("Informe um horário especial válido (início antes do fim).")
    const item: DataEspecial = {
      id: novoId(),
      inicio,
      fim: fimReal,
      tipo,
      ...(tipo === "horario_especial" ? { horario: `${hIni} às ${hFim}` } : {}),
      ...(motivo.trim() ? { motivo: motivo.trim() } : {}),
    }
    // Remove os períodos já passados ao salvar a lista nova
    onChange(ordenar([...vigentes, item]))
    setInicio("")
    setFim("")
    setMotivo("")
  }

  const adicionarFeriado = (f: { inicio: string; fim: string; motivo: string }) => {
    onChange(ordenar([...vigentes, { id: novoId(), inicio: f.inicio, fim: f.fim, tipo: "fechado", motivo: f.motivo }]))
  }

  const remover = (id: string) => onChange(vigentes.filter((d) => d.id !== id))

  return (
    <div className="pt-4 border-t border-slate-100 space-y-3">
      <div className="flex items-start gap-2">
        <CalendarOff className="w-4 h-4 text-indigo-600 mt-0.5 shrink-0" />
        <div>
          <div className="text-xs font-bold text-slate-900">Feriados e datas especiais</div>
          <p className="text-[11px] text-slate-500">
            Cadastre os dias em que a loja vai fechar ou abrir em horário diferente. A IA não marca visita nesses dias e
            avisa o cliente.
          </p>
        </div>
      </div>

      {sugestoes.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-[11px] font-semibold text-slate-600">Próximos feriados (clique para marcar como fechado):</div>
          <div className="flex flex-wrap gap-1.5">
            {sugestoes.map((f) => (
              <button
                key={`${f.inicio}-${f.motivo}`}
                type="button"
                onClick={() => adicionarFeriado(f)}
                className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:border-indigo-300 hover:bg-indigo-50 text-[11px] text-slate-700 cursor-pointer flex items-center gap-1"
              >
                <Plus className="w-3 h-3" />
                {f.motivo} · {fmtCurta(f.inicio)}
                {f.fim !== f.inicio ? `–${fmtCurta(f.fim)}` : ""}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
          <label className="space-y-1">
            <span className="block text-[11px] font-semibold text-slate-700">De</span>
            <input
              type="date"
              min={hoje}
              value={inicio}
              onChange={(e) => {
                setInicio(e.target.value)
                if (!fim || fim < e.target.value) setFim(e.target.value)
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
            />
          </label>
          <label className="space-y-1">
            <span className="block text-[11px] font-semibold text-slate-700">Até</span>
            <input
              type="date"
              min={inicio || hoje}
              value={fim}
              onChange={(e) => setFim(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
            />
          </label>
          <label className="space-y-1 sm:col-span-2">
            <span className="block text-[11px] font-semibold text-slate-700">Motivo (opcional)</span>
            <input
              type="text"
              maxLength={80}
              placeholder="Ex.: Recesso de fim de ano"
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-slate-200/60 p-1">
            {(
              [
                { id: "fechado", label: "Loja fechada" },
                { id: "horario_especial", label: "Horário especial" },
              ] as const
            ).map((o) => (
              <button
                key={o.id}
                type="button"
                onClick={() => setTipo(o.id)}
                className={`px-3 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                  tipo === o.id ? "bg-white text-indigo-700 shadow-sm" : "text-slate-600"
                }`}
              >
                {o.label}
              </button>
            ))}
          </div>

          {tipo === "horario_especial" && (
            <div className="flex items-center gap-1.5 text-xs text-slate-600">
              <span>das</span>
              <input
                type="time"
                value={hIni}
                onChange={(e) => setHIni(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-mono"
              />
              <span>às</span>
              <input
                type="time"
                value={hFim}
                onChange={(e) => setHFim(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-mono"
              />
            </div>
          )}

          <button
            type="button"
            onClick={adicionar}
            className="ml-auto px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Adicionar período
          </button>
        </div>
        {erro && <div className="text-[11px] text-red-600">{erro}</div>}
      </div>

      {vigentes.length === 0 ? (
        <div className="text-[11px] text-slate-400">Nenhuma data especial cadastrada. Vale o horário normal acima.</div>
      ) : (
        <ul className="space-y-1.5">
          {vigentes.map((d) => (
            <li
              key={d.id}
              className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs ${
                d.tipo === "fechado" ? "bg-red-50/60 border-red-200 text-red-800" : "bg-amber-50/60 border-amber-200 text-amber-800"
              }`}
            >
              <span>{formatPeriodo(d)}</span>
              <button
                type="button"
                onClick={() => remover(d.id)}
                className="p-1 rounded-lg hover:bg-white/70 cursor-pointer shrink-0"
                aria-label="Remover período"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="text-[11px] text-slate-400">As mudanças valem depois de clicar em Salvar Configurações, no fim da página.</p>
    </div>
  )
}
