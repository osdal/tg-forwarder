import { useEffect, useState } from 'react'
import RichTextEditor from './RichTextEditor'

// Красивая модалка для уведомлений и подтверждений
const Dialog = ({ isOpen, title, message, type, onConfirm, onCancel }) => {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 sm:p-6">
      <div 
        className="absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity duration-300" 
        onClick={onCancel}
      ></div>
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-sm flex flex-col overflow-hidden transform transition-all duration-300 scale-100 opacity-100">
        <div className="p-6 text-center">
          <div className={`mx-auto flex items-center justify-center h-16 w-16 rounded-full mb-4 ${type === 'error' ? 'bg-red-50' : type === 'confirm' ? 'bg-amber-50' : 'bg-blue-50'}`}>
            {type === 'error' && <span className="text-3xl">⚠️</span>}
            {type === 'confirm' && <span className="text-3xl">❓</span>}
            {type === 'info' && <span className="text-3xl">💬</span>}
            {type === 'success' && <span className="text-3xl">✅</span>}
          </div>
          <h3 className="text-xl font-bold text-gray-900 mb-2">{title || 'Уведомление'}</h3>
          <p className="text-gray-500 text-sm leading-relaxed whitespace-pre-wrap">{message}</p>
        </div>
        <div className="p-4 bg-gray-50 flex justify-center gap-3 border-t border-gray-100">
          {type === 'confirm' && (
            <button onClick={onCancel} className="px-4 py-2.5 bg-white border border-gray-300 text-gray-700 rounded-xl font-bold hover:bg-gray-50 transition flex-1 shadow-sm">Отмена</button>
          )}
          <button onClick={onConfirm || onCancel} className={`px-4 py-2.5 text-white rounded-xl font-bold transition shadow-md flex-1 ${type === 'error' ? 'bg-red-600 hover:bg-red-700' : 'bg-blue-600 hover:bg-blue-700'}`}>
            ОК
          </button>
        </div>
      </div>
    </div>
  );
};

// Красивая модалка для контента
const Modal = ({ isOpen, onClose, title, children, maxWidth = "max-w-2xl" }) => {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6">
      <div 
        className="absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity duration-300" 
        onClick={onClose}
      ></div>
      <div className={`relative bg-white rounded-2xl shadow-2xl w-full ${maxWidth} flex flex-col max-h-[90vh] overflow-hidden transform transition-all duration-300 scale-100 opacity-100`}>
        <div className="flex justify-between items-center p-4 sm:p-6 border-b border-gray-100 bg-gray-50/50">
          <h2 className="text-xl font-bold text-gray-800">{title}</h2>
          <button onClick={onClose} className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition">&times;</button>
        </div>
        <div className="p-4 sm:p-6 overflow-y-auto flex-grow">
          {children}
        </div>
      </div>
    </div>
  );
};

// Баннер в панели: несъёмный, на всю ширину, показывается на всех вкладках
const AdBanner = ({ campaign, preview = false }) => {
  useEffect(() => {
    if (preview || !campaign?.impression_url) return
    try {
      const key = `ad_imp_${campaign.id}_${new Date().toISOString().slice(0, 10)}`
      if (sessionStorage.getItem(key)) return
      sessionStorage.setItem(key, '1')
      const img = new Image()
      img.src = campaign.impression_url
    } catch {}
  }, [campaign?.id, preview])

  if (!campaign) return null
  const textColor = campaign.text_color || '#ffffff'
  const inner = (
    <div className="flex items-center gap-3 sm:gap-5 px-3 sm:px-6 py-3">
      {campaign.image_url && (
        <img src={campaign.image_url} alt="" className="hidden sm:block h-16 w-32 object-cover rounded-lg shrink-0" />
      )}
      <div className="flex-grow min-w-0">
        <div className="text-[10px] uppercase tracking-wider opacity-70 mb-0.5">
          Реклама{campaign.points_per_click > 0 ? ` · +${campaign.points_per_click} балла за клик` : ''}
        </div>
        <div className="font-bold text-sm sm:text-lg truncate">{campaign.title || 'Заголовок баннера'}</div>
        {campaign.subtitle && <div className="text-[11px] sm:text-sm opacity-85 truncate">{campaign.subtitle}</div>}
      </div>
      <span
        className="shrink-0 font-bold text-xs sm:text-sm px-3 sm:px-4 py-2 rounded-lg transition"
        style={{ backgroundColor: 'rgba(255,255,255,0.18)', color: textColor }}
      >
        {campaign.cta_text || 'Перейти'} →
      </span>
    </div>
  )
  const cls = "block w-full mb-5 rounded-xl overflow-hidden shadow-sm border border-black/5 relative group no-underline"
  const style = { backgroundColor: campaign.bg_color || '#1d4ed8', color: textColor }
  if (preview) return <div className={cls} style={style}>{inner}</div>
  return (
    <a href={campaign.click_url} target="_blank" rel="noopener noreferrer" className={cls} style={style}>
      {inner}
    </a>
  )
}

const STEP_TYPES = [
  { value: 'remove_links', label: '🧹 Очистить ссылки' },
  { value: 'rewrite', label: '🔄 Рерайт' },
  { value: 'translate', label: '🇷🇺 Перевод' },
  { value: 'generate_text', label: '✨ Написать с ИИ' },
  { value: 'generate_image', label: '🎨 Сгенерировать картинку' },
  { value: 'attach_template', label: '📎 Прикрепить шаблон' },
  { value: 'condition', label: '🔀 Условие' },
  { value: 'condition_no_links', label: '🚫 Если нет ссылок' },
  { value: 'condition_empty', label: '📭 Если пусто' },
  { value: 'skip_publish', label: '🚫 Не публиковать' },
];

const makePipelineStep = (type) => {
  const params = {};
  if (type === 'rewrite') params.words = 30;
  if (type === 'generate_text') params.prompt = '';
  if (type === 'generate_image') { params.prompt = ''; params.width = 1080; params.height = 1080; }
  if (type === 'attach_template') { params.template_id = ''; params.mode = 'append'; }
  if (type === 'condition' || type === 'condition_no_links' || type === 'condition_empty') {
    params.then_steps = []; params.else_steps = [];
  }
  return { type, params };
};

const AddStepRow = ({ onAdd }) => {
  const [type, setType] = useState('remove_links');
  return (
    <div className="flex flex-col sm:flex-row gap-2">
      <select value={type} onChange={e => setType(e.target.value)} className="border rounded-lg p-2 text-sm flex-grow outline-none focus:ring-2 focus:ring-purple-500">
        {STEP_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
      </select>
      <button type="button" onClick={() => onAdd(makePipelineStep(type))} className="w-full sm:w-auto bg-gray-800 hover:bg-gray-900 text-white px-5 py-2 rounded-lg text-sm font-bold transition">+ Добавить шаг</button>
    </div>
  );
};

const MAX_STEP_DEPTH = 5;

const StepEditor = ({ steps, onChange, depth = 0, templates = [] }) => {
  const replaceAt = (idx, step) => onChange(steps.map((s, i) => i === idx ? step : s));
  const removeAt = (idx) => onChange(steps.filter((_, i) => i !== idx));
  const moveAt = (idx, dir) => {
    const copy = [...steps];
    if (dir === 'up' && idx > 0) [copy[idx - 1], copy[idx]] = [copy[idx], copy[idx - 1]];
    else if (dir === 'down' && idx < steps.length - 1) [copy[idx + 1], copy[idx]] = [copy[idx], copy[idx + 1]];
    onChange(copy);
  };
  const setParam = (idx, field, value) => {
    const step = steps[idx];
    replaceAt(idx, { ...step, params: { ...(step.params || {}), [field]: value } });
  };

  return (
    <div className={`flex flex-col gap-3 ${depth > 0 ? 'border-l-2 border-purple-200 pl-3 ml-1' : ''}`}>
      {steps.map((step, idx) => {
        const p = step.params || {};
        return (
          <div key={idx} className="bg-white p-3 rounded-xl border border-gray-200 shadow-sm">
            <div className="flex items-center gap-2">
              <span className="font-bold text-gray-400 w-8 text-center text-xs">{depth > 0 ? `${depth}.${idx + 1}` : idx + 1}</span>
              <select value={step.type} onChange={e => replaceAt(idx, makePipelineStep(e.target.value))} className="border rounded-lg p-2 text-sm font-bold flex-grow outline-none focus:ring-2 focus:ring-purple-500">
                {STEP_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
              <div className="flex gap-1 shrink-0">
                <button type="button" onClick={() => moveAt(idx, 'up')} disabled={idx === 0} className="text-gray-400 hover:text-gray-700 disabled:opacity-30 p-1">⬆️</button>
                <button type="button" onClick={() => moveAt(idx, 'down')} disabled={idx === steps.length - 1} className="text-gray-400 hover:text-gray-700 disabled:opacity-30 p-1">⬇️</button>
                <button type="button" onClick={() => removeAt(idx)} className="text-red-400 hover:text-red-600 p-1 font-bold">&times;</button>
              </div>
            </div>

            {step.type === 'rewrite' && (
              <div className="ml-10 mt-2 flex items-center gap-2">
                <span className="text-xs font-medium text-gray-600">Слов:</span>
                <input type="number" className="border rounded-lg p-1.5 text-sm w-24 outline-none focus:ring-2 focus:ring-purple-500" value={p.words || 30} onChange={e => setParam(idx, 'words', parseInt(e.target.value))} />
              </div>
            )}

            {step.type === 'generate_text' && (
              <div className="ml-10 mt-2">
                <input type="text" className="border rounded-lg p-2 text-sm w-full outline-none focus:ring-2 focus:ring-purple-500" placeholder="Инструкция для ИИ (например: 'Сделай текст короче')..." value={p.prompt || ''} onChange={e => setParam(idx, 'prompt', e.target.value)} />
              </div>
            )}

            {step.type === 'generate_image' && (
              <div className="ml-10 mt-2 flex flex-col sm:flex-row gap-2">
                <input type="text" className="border rounded-lg p-2 text-sm flex-grow outline-none focus:ring-2 focus:ring-purple-500" placeholder="Промпт картинки..." value={p.prompt || ''} onChange={e => setParam(idx, 'prompt', e.target.value)} />
                <div className="flex gap-2">
                  <input type="number" className="border rounded-lg p-2 text-sm w-20 outline-none focus:ring-2 focus:ring-purple-500" placeholder="Ширина" value={p.width || 1080} onChange={e => setParam(idx, 'width', parseInt(e.target.value))} />
                  <input type="number" className="border rounded-lg p-2 text-sm w-20 outline-none focus:ring-2 focus:ring-purple-500" placeholder="Высота" value={p.height || 1080} onChange={e => setParam(idx, 'height', parseInt(e.target.value))} />
                </div>
              </div>
            )}

            {step.type === 'attach_template' && (
              <div className="ml-10 mt-2 flex flex-col gap-2">
                {templates.length === 0 ? (
                  <p className="text-xs text-amber-600">Шаблонов пока нет. Создайте их во вкладке «Шаблоны».</p>
                ) : (
                  <div className="flex flex-col sm:flex-row gap-2">
                    <select className="border rounded-lg p-2 text-sm flex-grow outline-none focus:ring-2 focus:ring-purple-500" value={p.template_id || ''} onChange={e => setParam(idx, 'template_id', e.target.value ? parseInt(e.target.value) : '')}>
                      <option value="">-- Выбрать шаблон --</option>
                      {templates.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                    </select>
                    <select className="border rounded-lg p-2 text-sm outline-none focus:ring-2 focus:ring-purple-500" value={p.mode || 'append'} onChange={e => setParam(idx, 'mode', e.target.value)}>
                      <option value="append">В конец поста</option>
                      <option value="prepend">В начало поста</option>
                    </select>
                  </div>
                )}
                <p className="text-[11px] text-gray-400">Шаблон прикрепится к посту, если выполнение дойдёт до этого шага — удобно внутри веток условия.</p>
              </div>
            )}

            {step.type === 'skip_publish' && (
              <div className="ml-10 mt-2 bg-rose-50 border border-rose-100 p-3 rounded-lg">
                <p className="text-xs text-rose-800 font-medium">Пост останется в очереди, авто-публикация будет пропущена. Ручная публикация доступна кнопкой «Опубликовать».</p>
                <p className="text-[11px] text-rose-500 mt-1">Поставь шаг внутри ветки «Если совпало» или «Иначе» — запрет сработает только при выполнении условия.</p>
              </div>
            )}

            {step.type === 'condition' && (
              <div className="ml-10 mt-3 flex flex-col gap-3">
                <div className="flex flex-col gap-2">
                  <label className="text-xs font-bold text-gray-600">Фрагменты для поиска (один на строку)</label>
                  <textarea rows={3} className="border rounded-lg p-2 text-sm w-full outline-none focus:ring-2 focus:ring-purple-500 font-mono" placeholder={'tg-forwarder.duckdns.org/r/12\nref=partnerA'} value={(p.needles || []).join('\n')} onChange={e => setParam(idx, 'needles', e.target.value.split('\n').map(s => s.trim()).filter(Boolean))} />
                  <div className="flex flex-wrap gap-4">
                    <label className="flex items-center gap-2 text-xs text-gray-600 cursor-pointer">
                      <input type="checkbox" className="accent-purple-600" checked={p.mode !== 'all'} onChange={e => setParam(idx, 'mode', e.target.checked ? 'any' : 'all')} />
                      ИЛИ — достаточно любого совпадения
                    </label>
                    <label className="flex items-center gap-2 text-xs text-gray-600 cursor-pointer">
                      <input type="checkbox" className="accent-purple-600" checked={!!p.case_sensitive} onChange={e => setParam(idx, 'case_sensitive', e.target.checked)} />
                      Учитывать регистр
                    </label>
                  </div>
                  <p className="text-[11px] text-gray-400">Проверка идёт по тексту в момент шага — ставьте условие перед «Очистить ссылки».</p>
                </div>

                <div className="bg-purple-50 p-3 rounded-lg">
                  <div className="text-xs font-bold text-purple-800 mb-2">✅ Если совпало</div>
                  <StepEditor steps={p.then_steps || []} onChange={next => setParam(idx, 'then_steps', next)} depth={depth + 1} templates={templates} />
                </div>
                <div className="bg-gray-50 p-3 rounded-lg">
                  <div className="text-xs font-bold text-gray-700 mb-2">➡️ Иначе</div>
                  <StepEditor steps={p.else_steps || []} onChange={next => setParam(idx, 'else_steps', next)} depth={depth + 1} templates={templates} />
                </div>
              </div>
            )}

            {step.type === 'condition_no_links' && (
              <div className="ml-10 mt-3 flex flex-col gap-3 bg-amber-50 border border-amber-100 p-3 rounded-lg">
                <div className="text-xs font-bold text-amber-800 mb-1">🚫 Если в тексте нет ссылок</div>
                <p className="text-[11px] text-amber-600">THEN — если ссылок http/https нет. ELSE — если ссылки есть.</p>
                <div className="bg-purple-50 p-3 rounded-lg mt-2">
                  <div className="text-xs font-bold text-purple-800 mb-2">✅ Если ссылок нет</div>
                  <StepEditor steps={p.then_steps || []} onChange={next => setParam(idx, 'then_steps', next)} depth={depth + 1} templates={templates} />
                </div>
                <div className="bg-gray-50 p-3 rounded-lg mt-2">
                  <div className="text-xs font-bold text-gray-700 mb-2">➡️ Иначе (есть ссылки)</div>
                  <StepEditor steps={p.else_steps || []} onChange={next => setParam(idx, 'else_steps', next)} depth={depth + 1} templates={templates} />
                </div>
              </div>
            )}

            {step.type === 'condition_empty' && (
              <div className="ml-10 mt-3 flex flex-col gap-3 bg-blue-50 border border-blue-100 p-3 rounded-lg">
                <div className="text-xs font-bold text-blue-800 mb-1">📭 Если текст пуст</div>
                <p className="text-[11px] text-blue-600">THEN — если пост пуст или только пробелы. ELSE — если есть текст.</p>
                <div className="bg-purple-50 p-3 rounded-lg mt-2">
                  <div className="text-xs font-bold text-purple-800 mb-2">✅ Если пусто</div>
                  <StepEditor steps={p.then_steps || []} onChange={next => setParam(idx, 'then_steps', next)} depth={depth + 1} templates={templates} />
                </div>
                <div className="bg-gray-50 p-3 rounded-lg mt-2">
                  <div className="text-xs font-bold text-gray-700 mb-2">➡️ Иначе (есть текст)</div>
                  <StepEditor steps={p.else_steps || []} onChange={next => setParam(idx, 'else_steps', next)} depth={depth + 1} templates={templates} />
                </div>
              </div>
            )}
          </div>
        );
      })}

      {depth >= MAX_STEP_DEPTH ? (
        <p className="text-xs text-amber-600">Достигнута максимальная вложенность ({MAX_STEP_DEPTH})</p>
      ) : (
        <AddStepRow onAdd={step => onChange([...steps, step])} />
      )}
    </div>
  );
};

const stripHtml = (s) => {
  if (!s) return '';
  return String(s).replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
};

const fmtDateTime = (s) => {
  if (!s) return '—';
  const iso = /Z|[+-]\d\d:?\d\d$/.test(s) ? s : s + 'Z';
  const d = new Date(iso);
  return isNaN(d.getTime()) ? s : d.toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

let adBannerFetchedAt = 0

function App() {
  const [token, setToken] = useState(localStorage.getItem('token'))
  const [password, setPassword] = useState("")
  
  const [activeTab, setActiveTab] = useState('posts')
  const [posts, setPosts] = useState([])
  const [trashPosts, setTrashPosts] = useState([])
  const [mediaLib, setMediaLib] = useState([])
  const [mediaFolders, setMediaFolders] = useState([])
  const [templates, setTemplates] = useState([])
  const [folders, setFolders] = useState([])
  const [metrics, setMetrics] = useState(null)
  const [umamiWebsiteId, setUmamiWebsiteId] = useState("")
  const [umamiUrl, setUmamiUrl] = useState("https://plausibl.duckdns.org")
  const [partners, setPartners] = useState([])
  const [sources, setSources] = useState([])
  const [licenses, setLicenses] = useState([])
  const [loading, setLoading] = useState(true)
  
  const [status, setStatus] = useState({ bot_online: false, collector_online: false })
  const [license, setLicense] = useState(null)
  const [geminiKey, setGeminiKey] = useState("")
  const [geminiTesting, setGeminiTesting] = useState(false)
  const [geminiStatus, setGeminiStatus] = useState(null)
  
  const [queueSourceFilter, setQueueSourceFilter] = useState('all')

  const [editingPost, setEditingPost] = useState(null)
  const [editText, setEditText] = useState("")
  const [uploading, setUploading] = useState(false)
  const [attachMode, setAttachMode] = useState("append")
  const [selectedTemplate, setSelectedTemplate] = useState("")
  const [runningPipeline, setRunningPipeline] = useState(false)
  
  const [aiLoading, setAiLoading] = useState(false)
  const [linkClearing, setLinkClearing] = useState(false)
  const [aiPrompt, setAiPrompt] = useState("")
  const [aiGenerating, setAiGenerating] = useState(false)
  
  const [imagePrompt, setImagePrompt] = useState("")
  const [imageGenerating, setImageGenerating] = useState(false)
  const [imageWidth, setImageWidth] = useState(1080)
  const [imageHeight, setImageHeight] = useState(1080)
  const [imageModel, setImageModel] = useState("flux")
  const [imageSeed, setImageSeed] = useState("")
  const [imageModels, setImageModels] = useState(["flux", "turbo"])
  const [lastGeneratedMediaId, setLastGeneratedMediaId] = useState(null)
  const [libImageGenerating, setLibImageGenerating] = useState(false)
  const [libImagePrompt, setLibImagePrompt] = useState("")
  
  const [wordCount, setWordCount] = useState("")
  const [postButtons, setPostButtons] = useState([])
  
  const [showLibSelector, setShowLibSelector] = useState(false)
  const [libTargetType, setLibTargetType] = useState("post")
  const [libUploading, setLibUploading] = useState(false)
  const [refetching, setRefetching] = useState(false)
  const [cacheBuster, setCacheBuster] = useState(Date.now())
  const [clearing, setClearing] = useState(false)

  const [editingSource, setEditingSource] = useState(null)
  const [sourceTemplateId, setSourceTemplateId] = useState("")
  
  const [pipelineSource, setPipelineSource] = useState(null)
  const [pipelineSteps, setPipelineSteps] = useState([])
  const [savingPipeline, setSavingPipeline] = useState(false)

  const [newTemplate, setNewTemplate] = useState({ name: "", text: "", attach_mode: "append", folder_id: "", media_json: [], buttons_json: [] })
  const [editingTemplate, setEditingTemplate] = useState(null)
  const [editTemplateData, setEditTemplateData] = useState(null)
  const [newFolderName, setNewFolderName] = useState("")
  const [activeFolder, setActiveFolder] = useState(null)
  const [newMediaFolderName, setNewMediaFolderName] = useState("")
  const [activeMediaFolder, setActiveMediaFolder] = useState(null)
  const [libSelectFolder, setLibSelectFolder] = useState("")
  const [tplUploading, setTplUploading] = useState(false)
  const [editTplUploading, setEditTplUploading] = useState(false)

  const [newSourceInput, setNewSourceInput] = useState("")
  const [addingSource, setAddingSource] = useState(false)

  const [targets, setTargets] = useState([])
  const [newTargetInput, setNewTargetInput] = useState("")
  const [addingTarget, setAddingTarget] = useState(false)

  const [newPartnerName, setNewPartnerName] = useState("")
  const [newPartnerUrl, setNewPartnerUrl] = useState("")
  const [newPartnerPostbackUrl, setNewPartnerPostbackUrl] = useState("")
  const [newPartnerSecret, setNewPartnerSecret] = useState("")

  const [editingPartner, setEditingPartner] = useState(null)
  const [editPartnerName, setEditPartnerName] = useState("")
  const [editPartnerUrl, setEditPartnerUrl] = useState("")
  const [editPartnerPostbackUrl, setEditPartnerPostbackUrl] = useState("")
  const [editPartnerSecret, setEditPartnerSecret] = useState("")

  const [statsPartner, setStatsPartner] = useState(null)
  const [partnerStats, setPartnerStats] = useState(null)
  const [statsLoading, setStatsLoading] = useState(false)

  const [newLicClient, setNewLicClient] = useState("")
  const [newLicPlan, setNewLicPlan] = useState("pro")
  const [newLicDays, setNewLicDays] = useState(365)
  const [generatingLic, setGeneratingLic] = useState(false)
  const [generatedKey, setGeneratedKey] = useState("")
  const [coverLetter, setCoverLetter] = useState("")

  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
  const [viewAs, setViewAs] = useState(localStorage.getItem('viewAs') || 'owner')
  
  const [showUpgradeModal, setShowUpgradeModal] = useState(false)
  const [upgradeFeature, setUpgradeFeature] = useState("")

  // Реклама и бонусные баллы
  const [adInfo, setAdInfo] = useState(null)
  const [adCampaigns, setAdCampaigns] = useState([])
  const [adForm, setAdForm] = useState(null)
  const [adSaving, setAdSaving] = useState(false)
  const [adUploading, setAdUploading] = useState(false)
  const [adStats, setAdStats] = useState(null)
  const [adStatsLoading, setAdStatsLoading] = useState(false)

  // Стейт для красивого Диалога
  const [dialog, setDialog] = useState({ isOpen: false, title: "", message: "", type: "info", onConfirm: null, onCancel: null });

  const showAlert = (message, title = "Уведомление", type = "info") => {
    const close = () => setDialog(prev => ({ ...prev, isOpen: false }));
    setDialog({ isOpen: true, title, message, type, onConfirm: close, onCancel: close });
  };

  const showConfirm = (message, onConfirm, title = "Подтверждение") => {
    setDialog({ 
      isOpen: true, 
      title, 
      message, 
      type: "confirm", 
      onConfirm: () => { onConfirm(); setDialog(prev => ({ ...prev, isOpen: false })); },
      onCancel: () => setDialog(prev => ({ ...prev, isOpen: false }))
    });
  };

  const fetchWithAuth = async (url, options = {}) => {
    const headers = { 
      ...options.headers, 
      'Authorization': `Bearer ${token}`,
      'X-View-As': viewAs
    }
    const res = await fetch(url, { ...options, headers })
    if (res.status === 401 || res.status === 403) {
      if (res.status === 401) { localStorage.removeItem('token'); setToken(null); }
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Forbidden");
    }
    return res
  }

  const readError = async (res) => {
    try {
      const data = await res.json();
      return data.detail || data.message || `Ошибка ${res.status}`;
    } catch {
      return `Ошибка ${res.status}`;
    }
  }

  const fetchAdBanner = async (force = false) => {
    if (!token) return
    if (!force && Date.now() - adBannerFetchedAt < 5 * 60 * 1000) return
    try {
      const res = await fetchWithAuth('/api/ad/banner')
      if (res.ok) { setAdInfo(await res.json()); adBannerFetchedAt = Date.now() }
    } catch {}
  }

  const emptyAdForm = () => ({
    id: null, name: "", title: "", subtitle: "", image_url: "", cta_text: "Перейти",
    target_url: "", bg_color: "#1d4ed8", text_color: "#ffffff",
    audience_plans: ["free", "starter", "pro"],
    points_per_click: 0.5, cpc_usd: 0.10,
    max_clicks_per_day: 2, max_clicks_total: 0,
    is_active: false, starts_at: "", ends_at: ""
  })

  const fetchAdCampaigns = async () => {
    try {
      const res = await fetchWithAuth('/api/admin/ads')
      if (res.ok) setAdCampaigns(await res.json())
    } catch {}
  }

  const openAdEditor = (campaign = null) => {
    if (!campaign) { setAdForm(emptyAdForm()); return }
    setAdForm({
      id: campaign.id,
      name: campaign.name || "",
      title: campaign.title || "",
      subtitle: campaign.subtitle || "",
      image_url: campaign.image_url || "",
      cta_text: campaign.cta_text || "Перейти",
      target_url: campaign.target_url || "",
      bg_color: campaign.bg_color || "#1d4ed8",
      text_color: campaign.text_color || "#ffffff",
      audience_plans: campaign.audience_plans || ["free", "starter", "pro"],
      points_per_click: campaign.points_per_click ?? 0.5,
      cpc_usd: campaign.cpc_usd ?? 0.10,
      max_clicks_per_day: campaign.max_clicks_per_day ?? 2,
      max_clicks_total: campaign.max_clicks_total ?? 0,
      is_active: !!campaign.is_active,
      starts_at: campaign.starts_at ? campaign.starts_at.slice(0, 16) : "",
      ends_at: campaign.ends_at ? campaign.ends_at.slice(0, 16) : ""
    })
  }

  const handleSaveAd = async (e) => {
    e.preventDefault()
    if (!adForm) return
    if (!adForm.title.trim() || !adForm.target_url.trim()) return showAlert("Заполните заголовок и ссылку баннера.", "Ошибка", "error")
    if (!adForm.audience_plans.length) return showAlert("Выберите хотя бы один тариф для показа.", "Ошибка", "error")
    setAdSaving(true)
    try {
      const payload = { ...adForm }
      delete payload.id
      payload.points_per_click = Number(payload.points_per_click) || 0
      payload.cpc_usd = Number(payload.cpc_usd) || 0
      payload.max_clicks_per_day = Number(payload.max_clicks_per_day) || 1
      payload.max_clicks_total = Number(payload.max_clicks_total) || 0
      payload.starts_at = payload.starts_at || null
      payload.ends_at = payload.ends_at || null
      const url = adForm.id ? `/api/admin/ads/${adForm.id}` : '/api/admin/ads'
      const res = await fetchWithAuth(url, {
        method: adForm.id ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      })
      if (!res.ok) return showAlert(await readError(res), "Ошибка", "error")
      setAdForm(null)
      await fetchAdCampaigns()
      await fetchAdBanner(true)
      showAlert(adForm.id ? "Баннер обновлён." : "Баннер создан.", "Готово", "success")
    } finally { setAdSaving(false) }
  }

  const handleAdUpload = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setAdUploading(true)
    try {
      const fd = new FormData(); fd.append('file', file)
      const res = await fetchWithAuth('/api/admin/ads/upload', { method: 'POST', body: fd })
      if (!res.ok) return showAlert(await readError(res), "Ошибка загрузки", "error")
      const data = await res.json()
      setAdForm(prev => prev ? { ...prev, image_url: data.url } : prev)
    } finally { setAdUploading(false); e.target.value = '' }
  }

  const handleToggleAd = async (campaign) => {
    const res = await fetchWithAuth(`/api/admin/ads/${campaign.id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ is_active: !campaign.is_active })
    })
    if (res.ok) { await fetchAdCampaigns(); await fetchAdBanner(true) }
  }

  const handleDeleteAd = (campaign) => {
    showConfirm(`Удалить баннер «${campaign.name || campaign.title}»? Статистика кликов тоже удалится.`, async () => {
      const res = await fetchWithAuth(`/api/admin/ads/${campaign.id}`, { method: 'DELETE' })
      if (!res.ok) return showAlert(await readError(res), "Ошибка", "error")
      await fetchAdCampaigns(); await fetchAdBanner(true)
    })
  }

  const openAdStats = async (campaign) => {
    setAdStatsLoading(true); setAdStats({ campaign, by_day: [], totals: {} })
    try {
      const res = await fetchWithAuth(`/api/admin/ads/${campaign.id}/stats?days=30`)
      if (res.ok) setAdStats(await res.json())
    } finally { setAdStatsLoading(false) }
  }

  const fetchData = async () => {
    if (!token) return
    try {
      const [postsRes, trashRes, libRes, tplRes, foldRes, mediaFoldRes, metRes, srcRes, licInfoRes, setRes, tgtRes, partnersRes] = await Promise.all([
        fetchWithAuth('/api/posts?trash=false'),
        fetchWithAuth('/api/posts?trash=true'),
        fetchWithAuth('/api/media-library'),
        fetchWithAuth('/api/templates'),
        fetchWithAuth('/api/template-folders'),
        fetchWithAuth('/api/media-folders'),
        fetchWithAuth('/api/metrics'),
        fetchWithAuth('/api/sources'),
        fetchWithAuth('/api/license/info'),
        fetchWithAuth('/api/settings'),
        fetchWithAuth('/api/targets'),
        fetchWithAuth('/api/partners')
      ])
      setPosts(await postsRes.json()); setTrashPosts(await trashRes.json());
      setMediaLib(await libRes.json()); setTemplates(await tplRes.json()); 
      setFolders(await foldRes.json()); setMediaFolders(await mediaFoldRes.json()); setMetrics(await metRes.json()); setSources(await srcRes.json());
      setTargets(await tgtRes.json());
      setPartners(await partnersRes.json());
      
      const licData = await licInfoRes.json();
      setLicense(licData);

      const settingsData = await setRes.json();
      if (settingsData.gemini_api_key) setGeminiKey(settingsData.gemini_api_key);

      if (licData.plan === 'owner' && viewAs === 'owner') {
        const licListRes = await fetchWithAuth('/api/admin/licenses');
        setLicenses(await licListRes.json());
      }
      await fetchAdBanner();
    } catch (err) { console.error(err) } finally { setLoading(false) }
  }

  const fetchStatus = async () => {
    if (!token) return
    try {
      const res = await fetchWithAuth('/api/status')
      setStatus(await res.json())
    } catch (err) {}
  }

  useEffect(() => {
    localStorage.setItem('viewAs', viewAs);
    if (token) {
      setLoading(true);
      fetchData();
      fetchAdBanner(true);
    }
  }, [viewAs, token]);

  useEffect(() => {
    if (activeTab === 'licenses' && viewAs !== 'owner') {
      setActiveTab('posts');
    }
    if (activeTab === 'ads' && viewAs !== 'owner') {
      setActiveTab('posts');
    }
  }, [viewAs, activeTab]);

  useEffect(() => {
    if (activeTab === 'ads' && isOwner && viewAs === 'owner') {
      fetchAdCampaigns();
    }
  }, [activeTab, viewAs]);

  useEffect(() => { 
    if (token) {
      fetchData();
      fetchStatus();
      const interval = setInterval(() => {
        fetchData();
        fetchStatus();
      }, 10000);
      return () => clearInterval(interval);
    } 
  }, [token])

  useEffect(() => {
    // При переключении «Просмотр как» лицензия обновляется позже — ждём её,
    // чтобы не ловить 403 от /api/ai/image-models на переходном рендере.
    const ready = viewAs === 'owner' || license?.plan !== 'owner'
    if (token && ready && license?.limits?.image_gen_enabled) {
      fetchWithAuth('/api/ai/image-models')
        .then(r => r.json())
        .then(d => { if (d.models?.length) setImageModels(d.models); })
        .catch(() => {});
    }
  }, [token, license, viewAs]);

  useEffect(() => {
    window.onTelegramAuth = async (user) => {
      try {
        const res = await fetch('/api/auth/telegram', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(user) })
        if (res.ok) { const data = await res.json(); localStorage.setItem('token', data.token); setToken(data.token) }
      } catch (e) { showAlert("Ошибка сети", "Ошибка", "error") }
    }
    const container = document.getElementById('telegram-login-container')
    if (container && !token) {
      const script = document.createElement('script')
      script.src = "https://telegram.org/js/telegram-widget.js?22"
      script.setAttribute('data-telegram-login', 'tel_forw_bot')
      script.setAttribute('data-size', 'large'); script.setAttribute('data-onauth', 'onTelegramAuth(user)')
      script.async = true; container.appendChild(script)
    }
  }, [token])

  const handleDevLogin = async (e) => {
    e.preventDefault()
    try {
      const res = await fetch('/api/auth/dev', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password }) })
      if (res.ok) { const data = await res.json(); localStorage.setItem('token', data.token); setToken(data.token) }
      else showAlert("Неверный пароль", "Ошибка", "error")
    } catch (err) { showAlert("Ошибка сети", "Ошибка", "error") }
  }

  const handleSaveGemini = async () => {
    try {
      await fetchWithAuth('/api/settings/gemini', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ api_key: geminiKey })
      });
      showAlert("Ключ сохранен!", "Успех", "success");
    } catch (err) { showAlert("Ошибка сохранения", "Ошибка", "error"); }
  }

  const handleTestGemini = async () => {
    setGeminiTesting(true); setGeminiStatus(null);
    try {
      const res = await fetchWithAuth('/api/settings/gemini/test', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ api_key: geminiKey })
      });
      const data = await res.json();
      if (res.ok) setGeminiStatus({ type: 'success', msg: data.message });
      else setGeminiStatus({ type: 'error', msg: data.detail });
    } catch (err) { setGeminiStatus({ type: 'error', msg: "Ошибка сети" }); }
    finally { setGeminiTesting(false); }
  }

  const openPipeline = (source) => {
    setPipelineSource(source);
    try { setPipelineSteps(JSON.parse(source.pipeline_json || '[]')); } catch { setPipelineSteps([]); }
  }

  const addPipelineStep = (type) => {
    const newStep = { type, params: {} };
    if (type === 'rewrite') newStep.params.words = 30;
    if (type === 'generate_text') newStep.params.prompt = "";
    if (type === 'generate_image') { newStep.params.prompt = ""; newStep.params.width = 1080; newStep.params.height = 1080; }
    setPipelineSteps([...pipelineSteps, newStep]);
  }

  const updatePipelineStep = (index, field, value) => {
    const newSteps = [...pipelineSteps];
    if (field === 'type') {
      newSteps[index] = { type: value, params: {} };
      if (value === 'rewrite') newSteps[index].params.words = 30;
      if (value === 'generate_text') newSteps[index].params.prompt = "";
      if (value === 'generate_image') { newSteps[index].params.prompt = ""; newSteps[index].params.width = 1080; newSteps[index].params.height = 1080; }
    } else {
      newSteps[index].params[field] = value;
    }
    setPipelineSteps(newSteps);
  }

  const movePipelineStep = (index, direction) => {
    const newSteps = [...pipelineSteps];
    if (direction === 'up' && index > 0) [newSteps[index - 1], newSteps[index]] = [newSteps[index], newSteps[index - 1]];
    else if (direction === 'down' && index < newSteps.length - 1) [newSteps[index + 1], newSteps[index]] = [newSteps[index], newSteps[index + 1]];
    setPipelineSteps(newSteps);
  }

  const savePipeline = async () => {
    setSavingPipeline(true);
    try {
      await fetchWithAuth(`/api/sources/${pipelineSource.id}/pipeline`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ steps: pipelineSteps })
      });
      setPipelineSource(null); fetchData();
    } catch (err) { showAlert("Ошибка сохранения", "Ошибка", "error"); } finally { setSavingPipeline(false); }
  }

  const handleRunPipeline = async () => {
    showConfirm("Прогнать цепочку? Текущий текст будет перезаписан.", async () => {
      setRunningPipeline(true);
      try {
        const res = await fetchWithAuth(`/api/posts/${editingPost.id}/run-pipeline`, { method: 'POST' });
        if (res.ok) {
          setCacheBuster(Date.now());
          const updated = await fetchWithAuth(`/api/posts/${editingPost.id}`).then(r => r.json());
          setEditingPost(updated); setEditText(updated.text || ""); fetchData();
        } else showAlert((await res.json()).detail, "Ошибка", "error");
      } catch (err) { showAlert(err.message, "Ошибка", "error"); } finally { setRunningPipeline(false); }
    });
  }

  const handleCreateLicense = async (e) => {
    e.preventDefault(); if (!newLicClient.trim()) return showAlert("Введите имя клиента", "Внимание", "error");
    setGeneratingLic(true);
    try {
      const res = await fetchWithAuth('/api/admin/licenses', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ client_name: newLicClient, plan: newLicPlan, days: parseInt(newLicDays) })
      });
      if (res.ok) {
        const data = await res.json();
        setGeneratedKey(data.license_key);
        setCoverLetter(`Спасибо за покупку TG Forwarder! 🚀\n\n1. Скачайте архив...\n2. Запустите install...\n3. Введите ключ:\n${data.license_key}`);
        setNewLicClient(""); fetchData();
      } else showAlert(`Ошибка: ${(await res.json()).detail}`, "Ошибка", "error");
    } finally { setGeneratingLic(false); }
  }

  const handleToggleLicense = async (id) => { await fetchWithAuth(`/api/admin/licenses/${id}/toggle`, { method: 'PATCH' }); fetchData(); }
  const handleDeleteLicense = async (id) => { 
    showConfirm("Удалить запись о лицензии?", async () => {
      await fetchWithAuth(`/api/admin/licenses/${id}`, { method: 'DELETE' }); fetchData(); 
    });
  }
  const copyToClipboard = (text) => { navigator.clipboard.writeText(text); showAlert("Скопировано!", "Успех", "success"); }
  const downloadZip = async () => {
    try {
      const res = await fetchWithAuth('/api/admin/download-latest')
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url; a.download = 'tg-forwarder.zip'
      document.body.appendChild(a); a.click(); a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (err) { showAlert(err.message, "Ошибка", "error") }
  }

  const handleClearChannel = async () => { 
    showConfirm("Удалить все сообщения из канала?", async () => {
      setClearing(true); 
      try { const res = await fetchWithAuth('/api/target-channel/clear', { method: 'POST' }); if (res.ok) showAlert((await res.json()).message, "Успех", "success"); else showAlert((await res.json()).detail, "Ошибка", "error"); } finally { setClearing(false); } 
    });
  }
  
  const handleAction = async (postId, action) => {
    try {
      const method = action === 'purge' ? 'DELETE' : 'POST';
      const res = await fetchWithAuth(`/api/posts/${postId}/${action}`, { method });
      if (res.ok) { fetchData(); return; }
      let detail = `Ошибка: ${res.status}`;
      try {
        const data = await res.json();
        if (data?.detail) detail = typeof data.detail === 'string' ? data.detail : JSON.stringify(data.detail);
      } catch {}
      showAlert(detail, "Ошибка", "error");
    } catch (err) { showAlert(err.message || "Ошибка сети", "Ошибка", "error"); }
  }

  const toggleSkipPublish = async () => {
    if (!editingPost) return;
    const next = !editingPost.skip_publish;
    try {
      const res = await fetchWithAuth(`/api/posts/${editingPost.id}/skip-publish`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ skip_publish: next })
      });
      if (res.ok) {
        setEditingPost({ ...editingPost, skip_publish: next });
        fetchData();
        showAlert(next ? 'Пост помечен «не публиковать»' : 'Запрет на публикацию снят', 'Успех', 'success');
      } else {
        showAlert(`Ошибка: ${(await res.json()).detail}`, 'Ошибка', 'error');
      }
    } catch (err) { showAlert(err.message || 'Ошибка сети', 'Ошибка', 'error'); }
  }
  
  const handleEmptyTrash = async () => { 
    showConfirm("Удалить ВСЕ посты из корзины?", async () => {
      if ((await fetchWithAuth(`/api/posts/trash/empty`, { method: 'DELETE' })).ok) fetchData(); 
    });
  }
  
  const handleRefetch = async (postId) => { 
    setRefetching(true); 
    try { const res = await fetchWithAuth(`/api/posts/${postId}/refetch`, { method: 'POST' }); if (res.ok) { showAlert((await res.json()).message, "Успех", "success"); setCacheBuster(Date.now()); const single = await fetchWithAuth(`/api/posts/${postId}`).then(r => r.json()); setEditingPost(single); fetchData(); } else showAlert((await res.json()).detail, "Ошибка", "error"); } finally { setRefetching(false); } 
  }
  
  const handleCreateManualPost = async () => { try { const res = await fetchWithAuth('/api/manual-post', { method: 'POST' }); if (res.ok) { const data = await res.json(); const newPost = await fetchWithAuth(`/api/posts/${data.id}`).then(r => r.json()); setEditingPost(newPost); setEditText(""); setPostButtons([]); setAiPrompt(""); setImagePrompt(""); setLastGeneratedMediaId(null); fetchData(); } else showAlert(`Ошибка: ${(await res.json()).detail}`, "Ошибка", "error"); } catch (err) { showAlert("Ошибка сети", "Ошибка", "error"); } }
  
  const saveEdit = async () => { try { await fetchWithAuth(`/api/posts/${editingPost.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: editText, buttons_json: postButtons.filter(b => b.text && b.url) }) }); closeEditor(); fetchData(); } catch (err) { showAlert("Ошибка", "Ошибка", "error"); } }
  
  const handleTranslate = async () => { 
    if (!aiEnabled) { setUpgradeFeature("Перевод текста"); setShowUpgradeModal(true); return; }
    if (!editText) return; setAiLoading(true); 
    try { const res = await fetchWithAuth('/api/ai/translate-formatted', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: editText }) }); if (res.ok) setEditText((await res.json()).result); else showAlert((await res.json()).detail, "Ошибка", "error"); } catch (err) { showAlert(err.message, "Ошибка", "error"); } finally { setAiLoading(false); } 
  }
  
  const handleRewrite = async () => { 
    if (!aiEnabled) { setUpgradeFeature("Рерайт текста"); setShowUpgradeModal(true); return; }
    if (!editText) return; setAiLoading(true); 
    try { const res = await fetchWithAuth('/api/ai/rewrite', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: editText, word_count: wordCount ? parseInt(wordCount) : null }) }); if (res.ok) setEditText((await res.json()).result); else showAlert((await res.json()).detail, "Ошибка", "error"); } catch (err) { showAlert(err.message, "Ошибка", "error"); } finally { setAiLoading(false); } 
  }
  
  const handleClearLinks = async () => { 
    if (!editText) return; setLinkClearing(true); 
    try { const res = await fetchWithAuth('/api/ai/remove-links', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: editText }) }); if (res.ok) setEditText((await res.json()).result); } finally { setLinkClearing(false); } 
  }
  
  const handleGenerateText = async () => { 
    if (!aiEnabled) { setUpgradeFeature("Написание текста через ИИ"); setShowUpgradeModal(true); return; }
    if (!aiPrompt.trim()) return showAlert("Напиши задание", "Внимание", "error"); 
    setAiGenerating(true); 
    try { const res = await fetchWithAuth('/api/ai/generate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt: aiPrompt, base_text: editText }) }); if (res.ok) setEditText((await res.json()).result); else showAlert(`Ошибка: ${(await res.json()).detail}`, "Ошибка", "error"); } catch (err) { showAlert(err.message, "Ошибка", "error"); } finally { setAiGenerating(false); } 
  }
  
  const handleGenerateImage = async (overridePrompt = null, replaceMediaId = null) => { 
    if (!imgEnabled) { setUpgradeFeature("Генерация картинок"); setShowUpgradeModal(true); return; }
    const p = overridePrompt ?? imagePrompt; if (!p.trim()) return showAlert("Введи промпт", "Внимание", "error"); 
    setImageGenerating(true); 
    try { if (replaceMediaId) { await fetchWithAuth(`/api/media/${replaceMediaId}`, { method: 'DELETE' }).catch(()=>{}); } const res = await fetchWithAuth('/api/ai/generate-image', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt: p, post_id: editingPost.id, width: parseInt(imageWidth), height: parseInt(imageHeight), model: imageModel, seed: imageSeed ? parseInt(imageSeed) : null }) }); if (res.ok) { const data = await res.json(); setCacheBuster(Date.now()); setLastGeneratedMediaId(data.media_id || null); const updated = await fetchWithAuth(`/api/posts/${editingPost.id}`).then(r => r.json()); setEditingPost(updated); if (!overridePrompt) setImagePrompt(""); fetchData(); } else showAlert(`Ошибка: ${(await res.json()).detail}`, "Ошибка", "error"); } catch (err) { showAlert(err.message, "Ошибка", "error"); } finally { setImageGenerating(false); } 
  }
  
  const handleGenerateLibraryImage = async () => { 
    if (!imgEnabled) { setUpgradeFeature("Генерация картинок"); setShowUpgradeModal(true); return; }
    if (!libImagePrompt.trim()) return showAlert("Введи промпт", "Внимание", "error"); 
    setLibImageGenerating(true); 
    try { const res = await fetchWithAuth('/api/ai/generate-image', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt: libImagePrompt, width: parseInt(imageWidth), height: parseInt(imageHeight), model: imageModel, seed: imageSeed ? parseInt(imageSeed) : null, folder_id: activeMediaFolder }) }); if (res.ok) { setCacheBuster(Date.now()); setLibImagePrompt(""); showAlert("Сохранено!", "Успех", "success"); fetchData(); } else showAlert(`Ошибка: ${(await res.json()).detail}`, "Ошибка", "error"); } catch (err) { showAlert(err.message, "Ошибка", "error"); } finally { setLibImageGenerating(false); } 
  }
  
  const handleUploadMedia = async (e) => {
    const file = e.target.files[0]; if (!file) return;
    setUploading(true);
    const formData = new FormData(); formData.append('file', file);
    try {
      const res = await fetchWithAuth(`/api/posts/${editingPost.id}/media`, { method: 'POST', body: formData });
      if (!res.ok) throw new Error(await readError(res));
      setCacheBuster(Date.now());
      const updated = await fetchWithAuth(`/api/posts/${editingPost.id}`).then(r => r.json());
      setEditingPost(updated); fetchData();
    } catch (err) {
      showAlert(`Не удалось загрузить файл: ${err.message}`, "Ошибка", "error");
    } finally { setUploading(false); e.target.value = null; }
  }
  
  const handleDeleteMedia = async (mediaId) => { 
    showConfirm("Удалить медиа?", async () => {
      const res = await fetchWithAuth(`/api/media/${mediaId}`, { method: 'DELETE' }); if (!res.ok) return showAlert("Ошибка удаления", "Ошибка", "error"); const updated = await fetchWithAuth(`/api/posts/${editingPost.id}`).then(r => r.json()); setEditingPost(updated); fetchData();
    });
  }
  
  const handleSaveToLib = async (mediaId) => {
    try {
      const folderParam = activeMediaFolder ? `?folder_id=${activeMediaFolder}` : '';
      const res = await fetchWithAuth(`/api/posts/${editingPost.id}/media/save-to-library/${mediaId}${folderParam}`, { method: 'POST' });
      if (res.ok) {
        fetchData();
        const folderName = activeMediaFolder ? mediaFolders.find(f => f.id === activeMediaFolder)?.name : null;
        showAlert(folderName ? `Медиа сохранено в папку «${folderName}»` : "Медиа сохранено в библиотеку!", "Успех", "success");
      } else showAlert(`${(await res.json()).detail}`, "Ошибка", "error");
    } catch (err) { showAlert("Ошибка сети", "Ошибка", "error"); }
  }
  
  const handleAttachFromLib = async (libId) => {
    const item = mediaLib.find(m => m.id === libId);
    if (!item) return;
    if (libTargetType === 'post') {
      const res = await fetchWithAuth(`/api/posts/${editingPost.id}/media/from-library/${libId}`, { method: 'POST' });
      if (!res.ok) return showAlert("Ошибка прикрепления", "Ошибка", "error");
      setCacheBuster(Date.now());
      const updated = await fetchWithAuth(`/api/posts/${editingPost.id}`).then(r => r.json());
      setEditingPost(updated);
    } else {
      const mediaItem = { key: item.key, type: item.type, name: item.original_name || item.key };
      if (editingTemplate && editTemplateData) {
        setEditTemplateData(prev => ({ ...prev, media_json: [...(prev.media_json || []), mediaItem] }));
      } else {
        setNewTemplate(prev => ({ ...prev, media_json: [...(prev.media_json || []), mediaItem] }));
      }
    }
    setShowLibSelector(false);
    fetchData();
  }
  
  const handleUploadToLib = async (e) => {
    const file = e.target.files[0]; if (!file) return;
    setLibUploading(true);
    const formData = new FormData(); formData.append('file', file);
    if (activeMediaFolder) formData.append('folder_id', activeMediaFolder);
    try {
      const res = await fetchWithAuth('/api/media-library/upload', { method: 'POST', body: formData });
      if (!res.ok) throw new Error(await readError(res));
      setCacheBuster(Date.now()); fetchData();
      showAlert("Файл загружен в библиотеку", "Успех", "success");
    } catch (err) {
      showAlert(`Не удалось загрузить файл: ${err.message}`, "Ошибка", "error");
    } finally { setLibUploading(false); e.target.value = null; }
  }
  
  const handleDeleteFromLib = async (libId) => { 
    showConfirm("Удалить файл из библиотеки?", async () => {
      await fetchWithAuth(`/api/media-library/${libId}`, { method: 'DELETE' }); fetchData(); 
    });
  }

  const handleCreateMediaFolder = async (e) => {
    e.preventDefault();
    const name = newMediaFolderName.trim();
    if (!name) return;
    const res = await fetchWithAuth('/api/media-folders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }) });
    if (!res.ok) return showAlert("Не удалось создать папку", "Ошибка", "error");
    setNewMediaFolderName(""); fetchData();
  }

  const handleDeleteMediaFolder = async (id) => {
    const folder = mediaFolders.find(f => f.id === id);
    const count = mediaLib.filter(m => m.folder_id === id).length;
    showConfirm(`Удалить папку «${folder?.name || ''}»?${count ? ` Файлы (${count}) останутся в медиатеке без папки.` : ''}`, async () => {
      const res = await fetchWithAuth(`/api/media-folders/${id}`, { method: 'DELETE' });
      if (!res.ok) return showAlert("Не удалось удалить папку", "Ошибка", "error");
      if (activeMediaFolder === id) setActiveMediaFolder(null);
      if (parseInt(libSelectFolder) === id) setLibSelectFolder("");
      fetchData();
    });
  }

  const handleMoveMedia = async (libId, folderId) => {
    const res = await fetchWithAuth(`/api/media-library/${libId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ folder_id: folderId }) });
    if (!res.ok) return showAlert("Не удалось переместить файл", "Ошибка", "error");
    fetchData();
  }
  
  const handleDownload = async (key, type) => { try { const response = await fetch(`/media/${key}`); if (!response.ok) throw new Error("Ошибка"); const blob = await response.blob(); const url = window.URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = `media_${Date.now()}.${key.split('.').pop() || 'jpg'}`; document.body.appendChild(a); a.click(); a.remove(); window.URL.revokeObjectURL(url); } catch (err) { showAlert("Ошибка скачивания", "Ошибка", "error"); } }
  
  const handleAttachTemplate = async () => { if (!selectedTemplate) return; const res = await fetchWithAuth(`/api/posts/${editingPost.id}/templates`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ template_id: parseInt(selectedTemplate), mode: attachMode }) }); if (!res.ok) return showAlert(`Ошибка: ${(await res.json()).detail}`, "Ошибка", "error"); const updated = await fetchWithAuth(`/api/posts/${editingPost.id}`).then(r => r.json()); setEditingPost(updated); fetchData(); setSelectedTemplate(""); }
  
  const handleDetachTemplate = async (tplId) => { const res = await fetchWithAuth(`/api/posts/${editingPost.id}/templates/${tplId}`, { method: 'DELETE' }); if (!res.ok) return showAlert("Ошибка", "Ошибка", "error"); const updated = await fetchWithAuth(`/api/posts/${editingPost.id}`).then(r => r.json()); setEditingPost(updated); fetchData(); }
  
  const handleAttachSourceTemplate = async () => { if (!sourceTemplateId) return; await fetchWithAuth(`/api/sources/${editingSource.id}/templates`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ template_id: parseInt(sourceTemplateId) }) }); const updatedSources = await fetchWithAuth('/api/sources').then(r => r.json()); setEditingSource(updatedSources.find(s => s.id === editingSource.id)); setSourceTemplateId(""); fetchData(); }
  
  const handleDetachSourceTemplate = async (tplId) => { await fetchWithAuth(`/api/sources/${editingSource.id}/templates/${tplId}`, { method: 'DELETE' }); const updatedSources = await fetchWithAuth('/api/sources').then(r => r.json()); setEditingSource(updatedSources.find(s => s.id === editingSource.id)); fetchData(); }
  
  const handleToggleAutoPublish = async (source, checked) => { await fetchWithAuth(`/api/sources/${source.id}/auto-publish`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ auto_publish: checked, auto_template_id: checked ? source.auto_template_id : null }) }); fetchData(); }
  
  const handleSetAutoTemplate = async (source, templateId) => { await fetchWithAuth(`/api/sources/${source.id}/auto-publish`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ auto_publish: source.auto_publish, auto_template_id: templateId ? parseInt(templateId) : null }) }); fetchData(); }
  
  const openEditTemplate = (tpl) => { setEditingTemplate(tpl); setEditTemplateData({ name: tpl.name, text: tpl.text || "", attach_mode: tpl.mode, folder_id: tpl.folder_id || "", media_json: JSON.parse(JSON.stringify(tpl.media_json || [])), buttons_json: JSON.parse(JSON.stringify(tpl.buttons_json || [])) }); }
  
  const closeEditTemplate = () => { setEditingTemplate(null); setEditTemplateData(null); }
  
  const handleUpdateTemplate = async (e) => { e.preventDefault(); const cleanButtons = editTemplateData.buttons_json.filter(b => b.text && b.url); const res = await fetchWithAuth(`/api/templates/${editingTemplate.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...editTemplateData, buttons_json: cleanButtons, folder_id: editTemplateData.folder_id ? parseInt(editTemplateData.folder_id) : null }) }); if (!res.ok) return showAlert("Ошибка обновления шаблона", "Ошибка", "error"); closeEditTemplate(); fetchData(); }
  
  const handleUploadEditTemplateMedia = async (e) => {
    const file = e.target.files[0]; if (!file) return;
    setEditTplUploading(true);
    const formData = new FormData(); formData.append('file', file);
    try {
      const res = await fetchWithAuth('/api/upload', { method: 'POST', body: formData });
      if (!res.ok) throw new Error(await readError(res));
      const data = await res.json();
      setEditTemplateData(prev => ({ ...prev, media_json: [...(prev.media_json || []), data] }));
    } catch (err) {
      showAlert(`Не удалось загрузить файл: ${err.message}`, "Ошибка", "error");
    } finally { setEditTplUploading(false); e.target.value = null; }
  }
  
  const removeEditTemplateMedia = (index) => { setEditTemplateData(prev => ({ ...prev, media_json: prev.media_json.filter((_, i) => i !== index) })); }
  const addEditTemplateButton = () => { setEditTemplateData(prev => ({ ...prev, buttons_json: [...(prev.buttons_json || []), { text: "", url: "" }] })); }
  const updateEditTemplateButton = (idx, field, value) => { const nb = [...editTemplateData.buttons_json]; nb[idx][field] = value; setEditTemplateData({ ...editTemplateData, buttons_json: nb }); }
  const removeEditTemplateButton = (idx) => { setEditTemplateData(prev => ({ ...prev, buttons_json: prev.buttons_json.filter((_, i) => i !== idx) })); }
  
  const handleUploadTemplateMedia = async (e) => {
    const file = e.target.files[0]; if (!file) return;
    setTplUploading(true);
    const formData = new FormData(); formData.append('file', file);
    try {
      const res = await fetchWithAuth('/api/upload', { method: 'POST', body: formData });
      if (!res.ok) throw new Error(await readError(res));
      const data = await res.json();
      setNewTemplate(prev => ({ ...prev, media_json: [...(prev.media_json || []), data] }));
    } catch (err) {
      showAlert(`Не удалось загрузить файл: ${err.message}`, "Ошибка", "error");
    } finally { setTplUploading(false); e.target.value = null; }
  }
  
  const removeTemplateMedia = (index) => setNewTemplate(prev => ({ ...prev, media_json: prev.media_json.filter((_, i) => i !== index) }));
  const addTemplateButton = () => setNewTemplate(prev => ({ ...prev, buttons_json: [...(prev.buttons_json || []), { text: "", url: "" }] }));
  const updateTemplateButton = (idx, field, value) => { const nb = [...newTemplate.buttons_json]; nb[idx][field] = value; setNewTemplate({ ...newTemplate, buttons_json: nb }); };
  const removeTemplateButton = (idx) => setNewTemplate(prev => ({ ...prev, buttons_json: prev.buttons_json.filter((_, i) => i !== idx) }));
  
  const handleCreateTemplate = async (e) => { e.preventDefault(); const cleanButtons = newTemplate.buttons_json.filter(b => b.text && b.url); await fetchWithAuth('/api/templates', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...newTemplate, buttons_json: cleanButtons, folder_id: newTemplate.folder_id ? parseInt(newTemplate.folder_id) : null }) }); setNewTemplate({ name: "", text: "", attach_mode: "append", folder_id: activeFolder || "", media_json: [], buttons_json: [] }); fetchData(); }
  
  const handleDeleteTemplate = async (id) => { 
    showConfirm("Удалить шаблон?", async () => {
      await fetchWithAuth(`/api/templates/${id}`, { method: 'DELETE' }); fetchData(); 
    });
  }
  
  const handleCreateFolder = async (e) => { e.preventDefault(); if (!newFolderName) return; await fetchWithAuth('/api/template-folders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: newFolderName }) }); setNewFolderName(""); fetchData(); }
  
  const handleDeleteFolder = async (id) => { 
    showConfirm("Удалить папку?", async () => {
      await fetchWithAuth(`/api/template-folders/${id}`, { method: 'DELETE' }); if (activeFolder === id) setActiveFolder(null); fetchData(); 
    });
  }

  const saveUmamiSettings = async () => {
    if (!umamiWebsiteId) {
      showAlert("Введите Website ID", "Ошибка", "error");
      return;
    }
    try {
      const res = await fetchWithAuth('/api/analytics/umami', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ website_id: umamiWebsiteId, url: umamiUrl })
      });
      if (res.ok) {
        showAlert("Настройки Umami сохранены", "Успех", "success");
      } else {
        showAlert(`Ошибка: ${(await res.json()).detail}`, "Ошибка", "error");
      }
    } catch (err) {
      showAlert(err.message, "Ошибка", "error");
    }
  }

  const handleAddSource = async (e) => { 
    e.preventDefault(); if (!newSourceInput) return; setAddingSource(true); 
    try { 
      const res = await fetchWithAuth('/api/sources', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ channel_input: newSourceInput }) }); 
      if (res.ok) { setNewSourceInput(""); fetchData(); } else showAlert(`Ошибка: ${(await res.json()).detail}`, "Ошибка", "error"); 
    } catch (err) { showAlert(err.message, "Ошибка", "error"); } finally { setAddingSource(false); } 
  }
  
  const handleToggleSource = async (id) => { await fetchWithAuth(`/api/sources/${id}/toggle`, { method: 'PATCH' }); fetchData(); }
  
  const handleDeleteSource = async (id) => { 
    showConfirm("Удалить источник?", async () => {
      await fetchWithAuth(`/api/sources/${id}`, { method: 'DELETE' }); fetchData(); 
    });
  }

  const handleAddTarget = async (e) => {
    e.preventDefault(); if (!newTargetInput) return; setAddingTarget(true);
    try {
      const res = await fetchWithAuth('/api/targets', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ channel_input: newTargetInput }) });
      if (res.ok) { setNewTargetInput(""); fetchData(); } else showAlert(`Ошибка: ${(await res.json()).detail}`, "Ошибка", "error");
    } catch (err) { showAlert(err.message, "Ошибка", "error"); } finally { setAddingTarget(false); }
  }

  const handleToggleTarget = async (id) => { await fetchWithAuth(`/api/targets/${id}/toggle`, { method: 'PATCH' }); fetchData(); }

  const handleDeleteTarget = async (id) => {
    showConfirm("Удалить целевой канал? Посты и источники, привязанные к нему, переключатся на канал по умолчанию.", async () => {
      await fetchWithAuth(`/api/targets/${id}`, { method: 'DELETE' }); fetchData();
    });
  }

  const fetchPartners = async () => {
    try {
      const res = await fetchWithAuth('/api/partners');
      if (res.ok) {
        const data = await res.json();
        setPartners(data);
      } else {
        showAlert(`Ошибка: ${(await res.json()).detail}`, "Ошибка", "error");
      }
    } catch (err) {
      showAlert(err.message, "Ошибка", "error");
    }
  }

  const createPartner = async () => {
    if (!newPartnerName || !newPartnerUrl) {
      showAlert("Заполните название и URL", "Ошибка", "error");
      return;
    }
    try {
      const res = await fetchWithAuth('/api/partners', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newPartnerName,
          url: newPartnerUrl,
          postback_url: newPartnerPostbackUrl,
          secret: newPartnerSecret
        })
      });
      if (res.ok) {
        setNewPartnerName("");
        setNewPartnerUrl("");
        setNewPartnerPostbackUrl("");
        setNewPartnerSecret("");
        await fetchPartners();
        showAlert("Лендинг создан", "Успех", "success");
      } else {
        showAlert(`Ошибка: ${(await res.json()).detail}`, "Ошибка", "error");
      }
    } catch (err) {
      showAlert(err.message, "Ошибка", "error");
    }
  }

  const handleEditPartner = (partner) => {
    setEditingPartner(partner);
    setEditPartnerName(partner.name);
    setEditPartnerUrl(partner.url);
    setEditPartnerPostbackUrl(partner.postback_url || "");
    setEditPartnerSecret(partner.secret || "");
  }

  const savePartner = async () => {
    if (!editPartnerName || !editPartnerUrl) {
      showAlert("Заполните название и URL", "Ошибка", "error");
      return;
    }
    try {
      const res = await fetchWithAuth(`/api/partners/${editingPartner.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: editPartnerName,
          url: editPartnerUrl,
          postback_url: editPartnerPostbackUrl,
          secret: editPartnerSecret
        })
      });
      if (res.ok) {
        setEditingPartner(null);
        await fetchPartners();
        showAlert("Лендинг обновлен", "Успех", "success");
      } else {
        showAlert(`Ошибка: ${(await res.json()).detail}`, "Ошибка", "error");
      }
    } catch (err) {
      showAlert(err.message, "Ошибка", "error");
    }
  }

  const handleTogglePartner = async (partner) => {
    try {
      const res = await fetchWithAuth(`/api/partners/${partner.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_active: !partner.is_active })
      });
      if (res.ok) {
        await fetchPartners();
      } else {
        showAlert(`Ошибка: ${(await res.json()).detail}`, "Ошибка", "error");
      }
    } catch (err) {
      showAlert(err.message, "Ошибка", "error");
    }
  }

  const handleDeletePartner = async (id) => {
    showConfirm("Удалить лендинг? Все клики по нему будут удалены.", async () => {
      try {
        const res = await fetchWithAuth(`/api/partners/${id}`, { method: 'DELETE' });
        if (res.ok) {
          await fetchPartners();
          showAlert("Лендинг удален", "Успех", "success");
        } else {
          showAlert(`Ошибка: ${(await res.json()).detail}`, "Ошибка", "error");
        }
      } catch (err) {
        showAlert(err.message, "Ошибка", "error");
      }
    });
  }

  const openPartnerStats = async (partner) => {
    setStatsPartner(partner);
    setPartnerStats(null);
    setStatsLoading(true);
    try {
      const res = await fetchWithAuth(`/api/partners/${partner.id}/stats`);
      if (res.ok) {
        setPartnerStats(await res.json());
      } else {
        showAlert(`Ошибка: ${(await res.json()).detail}`, "Ошибка", "error");
      }
    } catch (err) {
      showAlert(err.message, "Ошибка", "error");
    } finally {
      setStatsLoading(false);
    }
  }

  const handleSetSourceTarget = async (src, targetId) => {
    await fetchWithAuth(`/api/sources/${src.id}/target`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ target_channel_id: targetId ? Number(targetId) : null }) });
    fetchData();
  }
  
  const openEditor = (post) => { setEditingPost(post); setEditText(post.text || ""); setWordCount(""); setPostButtons(post.buttons_json || []); setAiPrompt(""); setImagePrompt(""); setLastGeneratedMediaId(null); }
  const closeEditor = () => { setEditingPost(null); setEditText(""); setPostButtons([]); setShowLibSelector(false); setAiPrompt(""); setImagePrompt(""); setLastGeneratedMediaId(null); }
  
  const getMediaUrl = (key) => `/media/${key}?v=${cacheBuster}`
  const getStatusColor = (status) => ({ new: 'bg-blue-100 text-blue-800', published: 'bg-green-100 text-green-800', scheduled: 'bg-yellow-100 text-yellow-800', deleted: 'bg-red-100 text-red-800' }[status] || 'bg-gray-100')

  const isOwner = license?.plan === 'owner'
  const aiEnabled = license?.limits?.ai_enabled ?? true
  const imgEnabled = license?.limits?.image_gen_enabled ?? true
  const analyticsEnabled = license?.limits?.analytics_enabled ?? false
  const maxSources = license?.limits?.max_sources ?? 5
  const sourcesLimitReached = maxSources !== -1 && sources.length >= maxSources
  const maxTargets = license?.limits?.max_target_channels ?? -1
  const targetsLimitReached = maxTargets !== -1 && targets.length >= maxTargets

  if (!token) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-100">
        <div className="bg-white p-8 rounded-lg shadow-lg max-w-md w-full">
          <h1 className="text-2xl font-bold text-center mb-6">Вход в TG Forwarder</h1>
          <div className="mb-6"><div id="telegram-login-container" className="flex justify-center"></div></div>
          <form onSubmit={handleDevLogin}>
            <input type="password" placeholder="JWT_SECRET из .env" className="w-full p-3 border rounded mb-4" value={password} onChange={e => setPassword(e.target.value)} />
            <button type="submit" className="w-full bg-blue-600 text-white py-3 rounded font-bold hover:bg-blue-700">Войти</button>
          </form>
        </div>
        <Dialog {...dialog} />
      </div>
    )
  }

  if (loading) return <div className="text-center mt-20 text-xl">Загрузка...</div>
  
  const filteredTemplates = activeFolder ? templates.filter(t => t.folder_id === activeFolder) : templates
  const filteredMedia = activeMediaFolder ? mediaLib.filter(m => m.folder_id === activeMediaFolder) : mediaLib
  const libSelectorMedia = libSelectFolder ? mediaLib.filter(m => m.folder_id === parseInt(libSelectFolder)) : mediaLib
  const filteredQueuePosts = queueSourceFilter === 'all' ? posts : posts.filter(p => p.source === queueSourceFilter)

  const MobileSidebar = () => (
    <div className={`fixed inset-0 z-[100] md:hidden transition-opacity duration-300 ${isMobileMenuOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}>
      <div className="absolute inset-0 bg-black bg-opacity-50" onClick={() => setIsMobileMenuOpen(false)}></div>
      <div className={`absolute top-0 left-0 h-full w-64 bg-white shadow-2xl transform transition-transform duration-300 ${isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full'} flex flex-col`}>
        <div className="p-4 border-b flex justify-between items-center bg-gray-50">
          <span className="font-bold text-lg text-gray-800">📨 Меню</span>
          <button onClick={() => setIsMobileMenuOpen(false)} className="w-10 h-10 flex items-center justify-center text-3xl leading-none text-gray-500 hover:text-black rounded-lg hover:bg-gray-100">&times;</button>
        </div>
        <div className="flex-grow overflow-y-auto p-4 flex flex-col gap-1">
          <button onClick={() => { setActiveTab('posts'); setIsMobileMenuOpen(false); }} className={`w-full text-left px-4 py-3 rounded-lg font-bold text-lg ${activeTab === 'posts' ? 'bg-blue-50 text-blue-700' : 'text-gray-700 hover:bg-gray-100'}`}>Очередь</button>
          <button onClick={() => { setActiveTab('trash'); setIsMobileMenuOpen(false); }} className={`w-full text-left px-4 py-3 rounded-lg font-bold text-lg ${activeTab === 'trash' ? 'bg-red-50 text-red-700' : 'text-gray-700 hover:bg-gray-100'}`}>Корзина</button>
          <button onClick={() => { setActiveTab('media'); setIsMobileMenuOpen(false); }} className={`w-full text-left px-4 py-3 rounded-lg font-bold text-lg ${activeTab === 'media' ? 'bg-blue-50 text-blue-700' : 'text-gray-700 hover:bg-gray-100'}`}>Медиа</button>
          <button onClick={() => { setActiveTab('sources'); setIsMobileMenuOpen(false); }} className={`w-full text-left px-4 py-3 rounded-lg font-bold text-lg ${activeTab === 'sources' ? 'bg-blue-50 text-blue-700' : 'text-gray-700 hover:bg-gray-100'}`}>Источники</button>
          {analyticsEnabled && <button onClick={() => { setActiveTab('partners'); setIsMobileMenuOpen(false); }} className={`w-full text-left px-4 py-3 rounded-lg font-bold text-lg ${activeTab === 'partners' ? 'bg-purple-50 text-purple-700' : 'text-gray-700 hover:bg-gray-100'}`}>Партнёрские ссылки</button>}
          <button onClick={() => { setActiveTab('templates'); setIsMobileMenuOpen(false); }} className={`w-full text-left px-4 py-3 rounded-lg font-bold text-lg ${activeTab === 'templates' ? 'bg-blue-50 text-blue-700' : 'text-gray-700 hover:bg-gray-100'}`}>Шаблоны</button>
          <button onClick={() => { setActiveTab('metrics'); setIsMobileMenuOpen(false); }} className={`w-full text-left px-4 py-3 rounded-lg font-bold text-lg ${activeTab === 'metrics' ? 'bg-blue-50 text-blue-700' : 'text-gray-700 hover:bg-gray-100'}`}>Метрики</button>
          {analyticsEnabled && <button onClick={() => { setActiveTab('analytics'); setIsMobileMenuOpen(false); }} className={`w-full text-left px-4 py-3 rounded-lg font-bold text-lg ${activeTab === 'analytics' ? 'bg-green-50 text-green-700' : 'text-gray-700 hover:bg-gray-100'}`}>Аналитика</button>}
          <button onClick={() => { setActiveTab('settings'); setIsMobileMenuOpen(false); }} className={`w-full text-left px-4 py-3 rounded-lg font-bold text-lg ${activeTab === 'settings' ? 'bg-blue-50 text-blue-700' : 'text-gray-700 hover:bg-gray-100'}`}>Настройки</button>
          {isOwner && viewAs === 'owner' && <button onClick={() => { setActiveTab('licenses'); setIsMobileMenuOpen(false); }} className={`w-full text-left px-4 py-3 rounded-lg font-bold text-lg ${activeTab === 'licenses' ? 'bg-purple-50 text-purple-700' : 'text-gray-700 hover:bg-gray-100'}`}>Лицензии</button>}
          {isOwner && viewAs === 'owner' && <button onClick={() => { setActiveTab('ads'); setIsMobileMenuOpen(false); }} className={`w-full text-left px-4 py-3 rounded-lg font-bold text-lg ${activeTab === 'ads' ? 'bg-amber-50 text-amber-700' : 'text-gray-700 hover:bg-gray-100'}`}>Реклама</button>}
        </div>
        <div className="p-4 border-t bg-gray-50">
          <button onClick={() => { localStorage.removeItem('token'); setToken(null); }} className="w-full bg-red-100 text-red-700 font-bold py-2 rounded-lg">Выйти</button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="max-w-7xl mx-auto p-4">
      <MobileSidebar />
      <Dialog {...dialog} />

      {viewAs !== 'owner' && (
        <div className="bg-red-500 text-white text-center py-2 px-4 text-sm font-bold sticky top-0 z-[90] shadow-lg mb-4 rounded-lg flex flex-col sm:flex-row justify-center items-center gap-2 sm:gap-4">
          <span>⚠️ РЕЖИМ ПРОСМОТРА: {viewAs.toUpperCase()}</span>
          <button onClick={() => setViewAs('owner')} className="bg-white text-red-500 px-3 py-1 rounded text-xs hover:bg-red-50 transition">Выйти из режима</button>
        </div>
      )}

      <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center mb-6 border-b pb-4 gap-4">
        <div className="flex items-center gap-4 w-full xl:w-auto">
          <button onClick={() => setIsMobileMenuOpen(true)} className="md:hidden p-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h16"></path></svg>
          </button>
          <div className="hidden md:block w-full md:w-auto overflow-x-auto whitespace-nowrap pb-2 md:pb-0">
            <div className="flex gap-4 items-center">
              <button onClick={() => setActiveTab('posts')} className={`text-lg xl:text-xl font-bold ${activeTab === 'posts' ? 'text-blue-600' : 'text-gray-400'}`}>Очередь</button>
              <button onClick={() => setActiveTab('trash')} className={`text-lg xl:text-xl font-bold ${activeTab === 'trash' ? 'text-red-600' : 'text-gray-400'}`}>Корзина</button>
              <button onClick={() => setActiveTab('media')} className={`text-lg xl:text-xl font-bold ${activeTab === 'media' ? 'text-blue-600' : 'text-gray-400'}`}>Медиа</button>
              <button onClick={() => setActiveTab('sources')} className={`text-lg xl:text-xl font-bold ${activeTab === 'sources' ? 'text-blue-600' : 'text-gray-400'}`}>Источники</button>
              {analyticsEnabled && <button onClick={() => setActiveTab('partners')} className={`text-lg xl:text-xl font-bold ${activeTab === 'partners' ? 'text-purple-600' : 'text-gray-400'}`}>Партнёрские ссылки</button>}
              <button onClick={() => setActiveTab('templates')} className={`text-lg xl:text-xl font-bold ${activeTab === 'templates' ? 'text-blue-600' : 'text-gray-400'}`}>Шаблоны</button>
              <button onClick={() => setActiveTab('metrics')} className={`text-lg xl:text-xl font-bold ${activeTab === 'metrics' ? 'text-blue-600' : 'text-gray-400'}`}>Метрики</button>
              {analyticsEnabled && <button onClick={() => setActiveTab('analytics')} className={`text-lg xl:text-xl font-bold ${activeTab === 'analytics' ? 'text-green-600' : 'text-gray-400'}`}>Аналитика</button>}
              <button onClick={() => setActiveTab('settings')} className={`text-lg xl:text-xl font-bold ${activeTab === 'settings' ? 'text-blue-600' : 'text-gray-400'}`}>Настройки</button>
              {isOwner && viewAs === 'owner' && <button onClick={() => setActiveTab('licenses')} className={`text-lg xl:text-xl font-bold ${activeTab === 'licenses' ? 'text-purple-600' : 'text-gray-400'}`}>Лицензии</button>}
              {isOwner && viewAs === 'owner' && <button onClick={() => setActiveTab('ads')} className={`text-lg xl:text-xl font-bold ${activeTab === 'ads' ? 'text-amber-600' : 'text-gray-400'}`}>Реклама</button>}
            </div>
          </div>
        </div>
        
        <div className="flex flex-wrap gap-4 items-center justify-between w-full xl:w-auto">
          <div className="flex gap-2 sm:gap-4 text-sm font-medium items-center flex-wrap">
            {license?.plan === 'owner' && (
              <select 
                value={viewAs} 
                onChange={(e) => setViewAs(e.target.value)}
                className="border rounded p-1 text-sm bg-purple-50 text-purple-700 font-bold outline-none cursor-pointer"
              >
                <option value="owner">👑 Owner</option>
                <option value="business">Business</option>
                <option value="pro">Pro</option>
                <option value="starter">Starter</option>
                <option value="free">Free</option>
              </select>
            )}
            
            {license && viewAs === 'owner' && (
              <div className="flex items-center gap-2 bg-indigo-50 px-2 py-1 rounded border border-indigo-200">
                <span className="text-xs font-bold text-indigo-700 uppercase">{license.plan}</span>
                <span className="text-xs text-indigo-500">({maxSources === -1 ? '∞' : maxSources} ист. · {maxTargets === -1 ? '∞' : maxTargets} кан.)</span>
              </div>
            )}
            
            <div className="flex items-center gap-2 bg-gray-50 px-2 py-1 rounded border">
              <span className={`w-2.5 h-2.5 rounded-full ${status.bot_online ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`}></span>
              <span className={status.bot_online ? 'text-green-700' : 'text-red-700'}>Бот</span>
            </div>
            <div className="flex items-center gap-2 bg-gray-50 px-2 py-1 rounded border">
              <span className={`w-2.5 h-2.5 rounded-full ${status.collector_online ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`}></span>
              <span className={status.collector_online ? 'text-green-700' : 'text-red-700'}>Сборщик</span>
            </div>
          </div>
          <button onClick={() => { localStorage.removeItem('token'); setToken(null); }} className="hidden md:block text-sm text-red-500 hover:underline ml-auto xl:ml-0">Выйти</button>
        </div>
      </div>

      {adInfo?.campaign && <AdBanner campaign={adInfo.campaign} />}

      {activeTab === 'posts' && (
        <div className="flex flex-col lg:flex-row gap-6">
          <div className="w-full lg:w-1/4 bg-white p-4 rounded shadow h-fit flex flex-col gap-4">
            <button onClick={handleCreateManualPost} className="w-full bg-indigo-600 hover:bg-indigo-700 text-white py-2 rounded font-bold shadow transition">➕ Создать пост</button>
            <div>
              <h2 className="text-lg font-bold mb-4">Папки</h2>
              <ul className="space-y-1">
                <li><button onClick={() => setQueueSourceFilter('all')} className={`w-full flex justify-between items-center text-left px-3 py-2 rounded ${queueSourceFilter === 'all' ? 'bg-blue-100 font-bold text-blue-800' : 'hover:bg-gray-100'}`}><span>📁 Все посты</span><span className="text-xs bg-gray-200 px-2 py-0.5 rounded-full text-gray-600">{posts.length}</span></button></li>
                {sources.map(s => {
                  const count = posts.filter(p => p.source === s.username).length;
                  return (
                    <li key={s.id}><button onClick={() => setQueueSourceFilter(s.username)} className={`w-full flex justify-between items-center text-left px-3 py-2 rounded ${queueSourceFilter === s.username ? 'bg-blue-100 font-bold text-blue-800' : 'hover:bg-gray-100'}`}><span className="truncate pr-2">{s.username === 'manual' ? '✍️ Ручные' : `@${s.username}`}</span><span className="text-xs bg-gray-200 px-2 py-0.5 rounded-full text-gray-600">{count}</span></button></li>
                  )
                })}
              </ul>
            </div>
          </div>
          <div className="w-full lg:w-3/4">
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
              {filteredQueuePosts.map(post => (
                <div key={post.id} className="bg-white rounded-lg shadow-md overflow-hidden flex flex-col">
                  {post.media_count > 0 ? (
                    <div className="h-48 bg-gray-200 relative">
                      {post.media[0].type === 'video' ? <video src={getMediaUrl(post.media[0].key)} className="w-full h-full object-cover" controls /> : <img src={getMediaUrl(post.media[0].key)} className="w-full h-full object-cover" />}
                      {post.media_count > 1 && <span className="absolute top-2 right-2 bg-black bg-opacity-70 text-white px-2 py-1 rounded text-sm z-10">+{post.media_count - 1} фото</span>}
                    </div>
                  ) : <div className="h-24 bg-gray-100 flex items-center justify-center text-gray-400">Без медиа</div>}
                  <div className="p-4 flex-grow flex flex-col">
                    <div className="flex justify-between items-center mb-1">
                      <span className="text-sm font-medium text-gray-500">{post.source === 'manual' ? '✍️ Ручной' : `@${post.source}`}</span>
                      <div className="flex items-center gap-1">
                        <span className={`text-xs px-2 py-1 rounded-full font-bold uppercase ${getStatusColor(post.status)}`}>{post.status}</span>
                        {post.skip_publish && <span className="text-[10px] px-2 py-1 rounded-full font-bold bg-rose-100 text-rose-700" title="Цепочка пометила пост как «не публиковать»">🚫 Не публиковать</span>}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] text-gray-400 mb-2" title="Время поступления поста от источника">
                      <span>🕓</span>
                      <span>Пришёл {post.created_at ? fmtDateTime(post.created_at) : '—'}</span>
                    </div>
                    <p className="text-gray-700 text-sm flex-grow line-clamp-4 whitespace-pre-wrap">{post.text || 'Без текста'}</p>
                    <div className="mt-4 flex flex-col gap-2">
                      <button onClick={() => openEditor(post)} className="w-full bg-blue-500 hover:bg-blue-600 text-white py-2 rounded text-sm font-medium">✏️ Редактировать</button>
                      {(post.status === 'new' || post.status === 'scheduled') && (
                        <div className="flex gap-2">
                          <button onClick={() => handleAction(post.id, 'approve')} className="flex-1 bg-green-500 text-white py-2 rounded text-sm">✅ Опубликовать</button>
                          <button onClick={() => handleAction(post.id, 'delete')} className="flex-1 bg-red-500 text-white py-2 rounded text-sm">🗑 В корзину</button>
                        </div>
                      )}
                      {post.status === 'published' && <button onClick={() => handleAction(post.id, 'unpublish')} className="w-full bg-orange-500 hover:bg-orange-600 text-white py-2 rounded text-sm font-medium">↩️ Отменить публикацию</button>}
                    </div>
                  </div>
                </div>
              ))}
              {filteredQueuePosts.length === 0 && <div className="col-span-full text-center py-10 text-gray-500">В этой папке нет постов</div>}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'media' && (
        <div className="flex flex-col lg:flex-row gap-6">
          <div className="w-full lg:w-1/4 bg-white p-4 rounded shadow h-fit">
            <h2 className="text-lg font-bold mb-4">Папки</h2>
            <ul className="mb-4 space-y-1">
              <li><button onClick={() => setActiveMediaFolder(null)} className={`w-full text-left px-3 py-2 rounded ${activeMediaFolder === null ? 'bg-blue-100 font-bold text-blue-800' : 'hover:bg-gray-100'}`}>Все материалы</button></li>
              {mediaFolders.map(f => (
                <li key={f.id} className="flex justify-between items-center group">
                  <button onClick={() => setActiveMediaFolder(f.id)} className={`flex-grow text-left px-3 py-2 rounded ${activeMediaFolder === f.id ? 'bg-blue-100 font-bold text-blue-800' : 'hover:bg-gray-100'}`}>📁 {f.name}</button>
                  <button onClick={() => handleDeleteMediaFolder(f.id)} className="text-red-400 opacity-0 group-hover:opacity-100 px-2">✕</button>
                </li>
              ))}
            </ul>
            <form onSubmit={handleCreateMediaFolder} className="flex gap-1">
              <input placeholder="Новая папка" className="border p-1 text-sm rounded w-full" value={newMediaFolderName} onChange={e => setNewMediaFolderName(e.target.value)} />
              <button type="submit" className="bg-gray-200 px-3 rounded text-sm font-bold">+</button>
            </form>
            <p className="text-[11px] text-gray-400 mt-3 leading-snug">Выбери папку перед загрузкой — новые файлы попадут в неё. Переместить готовый файл можно списком под его названием.</p>
          </div>

          <div className="w-full lg:w-3/4">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-4">
              <div>
                <h2 className="text-2xl font-bold">{activeMediaFolder ? `📁 ${mediaFolders.find(f => f.id === activeMediaFolder)?.name || ''}` : 'Медиа-библиотека'}</h2>
                <p className="text-xs text-gray-500 mt-1">{filteredMedia.length} {filteredMedia.length === 1 ? 'файл' : 'файлов'}{activeMediaFolder ? ' в этой папке' : ' всего'}</p>
              </div>
              <div className="relative w-full sm:w-auto">
                <input type="file" onChange={handleUploadToLib} disabled={libUploading} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
                <button className="w-full sm:w-auto bg-blue-600 text-white px-4 py-2 rounded shadow text-sm font-bold">{libUploading ? 'Загрузка...' : '+ Загрузить файл'}</button>
              </div>
            </div>

            <div className="mb-6 bg-emerald-50 p-4 rounded-lg border border-emerald-200">
              <h3 className="text-sm font-bold text-emerald-800 mb-2">🎨 Сгенерировать картинку в библиотеку</h3>
              <div className="flex flex-wrap gap-2 mb-2">
                <select value={imageModel} onChange={e => setImageModel(e.target.value)} className="border rounded p-1 text-sm">{imageModels.map(m => <option key={m} value={m}>{m}</option>)}</select>
                <select value={`${imageWidth}x${imageHeight}`} onChange={e => { const [w, h] = e.target.value.split('x').map(Number); setImageWidth(w); setImageHeight(h); }} className="border rounded p-1 text-sm">
                  <option value="1080x1080">Квадрат 1080×1080</option><option value="1080x1350">Портрет 1080×1350</option><option value="1920x1080">Альбом 1920×1080</option>
                </select>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input placeholder="Промпт..." className="flex-grow p-2 border rounded text-sm" value={libImagePrompt} onChange={e => setLibImagePrompt(e.target.value)} disabled={libImageGenerating} />
                <button onClick={handleGenerateLibraryImage} disabled={libImageGenerating} className="w-full sm:w-auto bg-emerald-600 text-white px-4 py-2 rounded text-sm disabled:opacity-50 whitespace-nowrap">{libImageGenerating ? 'Генерация...' : '🎨 Сгенерировать'}</button>
              </div>
              {activeMediaFolder && <p className="text-[11px] text-emerald-700 mt-2">Картинка сохранится в папку «{mediaFolders.find(f => f.id === activeMediaFolder)?.name}».</p>}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-4">
              {filteredMedia.map(m => (
                <div key={m.id} className="bg-white rounded shadow overflow-hidden group relative flex flex-col h-56">
                  <div className="relative h-32 overflow-hidden">
                    {m.type === 'video' ? <video src={getMediaUrl(m.key)} className="w-full h-full object-cover" controls /> : <img src={getMediaUrl(m.key)} className="w-full h-full object-cover" />}
                    <div className="absolute top-1 right-1 flex gap-1 opacity-0 group-hover:opacity-100 transition z-10">
                      <button onClick={() => handleDownload(m.key, m.type)} className="bg-blue-500 text-white w-6 h-6 flex items-center justify-center rounded">📥</button>
                      <button onClick={() => handleDeleteFromLib(m.id)} className="bg-red-500 text-white w-6 h-6 flex items-center justify-center rounded">✕</button>
                    </div>
                  </div>
                  <div className="px-2 py-1 text-[10px] text-gray-600 truncate leading-none" title={m.name || m.key}>{m.name || m.key}</div>
                  <select
                    value={m.folder_id || ''}
                    onChange={e => handleMoveMedia(m.id, e.target.value ? parseInt(e.target.value) : null)}
                    className="mx-2 mb-2 mt-auto text-[10px] border rounded px-1 py-1 bg-gray-50 text-gray-600"
                    title="Переместить в папку"
                  >
                    <option value="">📂 Без папки</option>
                    {mediaFolders.map(f => <option key={f.id} value={f.id}>📁 {f.name}</option>)}
                  </select>
                </div>
              ))}
              {filteredMedia.length === 0 && <div className="col-span-full text-center py-10 text-gray-500">{activeMediaFolder ? 'В этой папке пока нет материалов' : 'Библиотека пуста'}</div>}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'settings' && (
        <div className="max-w-2xl mx-auto">
          <div className="bg-white p-6 rounded-lg shadow mb-8">
            <h2 className="text-xl font-bold mb-4">🤖 Настройки ИИ (Google Gemini)</h2>
            <p className="text-sm text-gray-500 mb-4">
              Введите ваш Gemini API Key. Его можно получить бесплатно в{' '}
              <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline font-medium">
                Google AI Studio
              </a>.
            </p>
            <div className="flex flex-col gap-3">
              <input type="text" placeholder="AIzaSy..." className="w-full p-3 border rounded-lg font-mono text-sm" value={geminiKey} onChange={e => setGeminiKey(e.target.value)} />
              <div className="flex flex-col sm:flex-row gap-2">
                <button onClick={handleSaveGemini} className="w-full sm:w-auto bg-blue-600 text-white px-4 py-2 rounded font-bold text-sm">Сохранить ключ</button>
                <button onClick={handleTestGemini} disabled={geminiTesting} className="w-full sm:w-auto bg-gray-600 text-white px-4 py-2 rounded font-bold text-sm disabled:opacity-50">{geminiTesting ? 'Проверка...' : 'Проверить ключ'}</button>
              </div>
              {geminiStatus && <div className={`p-3 rounded text-sm ${geminiStatus.type === 'success' ? 'bg-green-50 text-green-800 border border-green-200' : 'bg-red-50 text-red-800 border border-red-200'}`}>{geminiStatus.type === 'success' ? '✅ ' : '❌ '} {geminiStatus.msg}</div>}
            </div>
          </div>

          {adInfo?.points && (
            <div className="bg-white p-6 rounded-lg shadow mb-8">
              <h2 className="text-xl font-bold mb-2">🎁 Бонусы за клики по рекламе</h2>
              <div className="flex items-baseline gap-2 mb-3">
                <span className="text-3xl font-bold text-amber-600">{adInfo.points.balance}</span>
                <span className="text-gray-500 text-sm">баллов ≈ ${adInfo.points.value_usd} скидки</span>
              </div>
              <p className="text-sm text-gray-500 mb-2">
                1 балл = ${adInfo.points.point_value_usd}. Клик по рекламному баннеру в панели даёт 0.5 балла,
                но не больше 2 кликов в день по одной рекламе. Дневной лимит — {adInfo.points.daily_cap} баллов.
              </p>
              <p className="text-sm text-gray-500">
                Баллы действуют {adInfo.points.ttl_days} дней. Скидка до {adInfo.points.max_discount_pct}% стоимости тарифа,
                минимум к оплате $1. Для применения напишите в{' '}
                <a href="https://t.me/osdal" target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline font-medium">Telegram</a>{' '}
                до оплаты апгрейда.
              </p>
            </div>
          )}
        </div>
      )}

      {activeTab === 'licenses' && isOwner && viewAs === 'owner' && (
        <div>
          <div className="bg-white p-4 sm:p-6 rounded-lg shadow mb-8">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-4">
              <h2 className="text-xl font-bold">Выдать новую лицензию</h2>
              <button onClick={downloadZip} className="w-full sm:w-auto text-center bg-green-600 hover:bg-green-700 text-white px-6 py-2 rounded shadow font-bold text-sm flex items-center justify-center gap-2 transition">📦 Скачать ZIP</button>
            </div>
            <form onSubmit={handleCreateLicense} className="flex flex-col sm:flex-row flex-wrap gap-4 items-start sm:items-end">
              <div className="flex-grow w-full sm:w-auto">
                <label className="block text-xs font-bold text-gray-600 mb-1">Имя клиента / Канал</label>
                <input type="text" className="w-full p-2 border rounded" value={newLicClient} onChange={e => setNewLicClient(e.target.value)} required />
              </div>
              <div className="w-full sm:w-auto">
                <label className="block text-xs font-bold text-gray-600 mb-1">Тариф</label>
                <select className="w-full sm:w-auto p-2 border rounded" value={newLicPlan} onChange={e => setNewLicPlan(e.target.value)}>
                  <option value="free">Free</option><option value="starter">Starter</option><option value="pro">Pro</option><option value="business">Business</option>
                </select>
              </div>
              <div className="w-full sm:w-auto">
                <label className="block text-xs font-bold text-gray-600 mb-1">Дней</label>
                <input type="number" className="w-full sm:w-24 p-2 border rounded" value={newLicDays} onChange={e => setNewLicDays(e.target.value)} required />
              </div>
              <button type="submit" disabled={generatingLic} className="w-full sm:w-auto bg-purple-600 text-white px-6 py-2 rounded font-bold disabled:opacity-50 h-[42px]">{generatingLic ? 'Генерация...' : 'Сгенерировать'}</button>
            </form>
          </div>

          {generatedKey && (
            <div className="bg-indigo-50 p-4 sm:p-6 rounded-lg shadow mb-8 border border-indigo-200">
              <h3 className="text-lg font-bold text-indigo-900 mb-2">✅ Лицензия создана!</h3>
              <div className="flex flex-col sm:flex-row gap-2 mb-4">
                <input type="text" readOnly value={generatedKey} className="w-full p-2 border rounded font-mono text-xs bg-white" />
                <button onClick={() => copyToClipboard(generatedKey)} className="w-full sm:w-auto bg-indigo-600 text-white px-4 py-2 rounded text-sm">Копировать</button>
              </div>
            </div>
          )}

          <div className="bg-white rounded-lg shadow overflow-hidden">
            <h2 className="text-xl font-bold p-4 border-b">Выданные лицензии</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left min-w-[600px]">
                <thead><tr className="bg-gray-50 text-sm"><th className="p-4">Клиент</th><th className="p-4 text-center">Тариф</th><th className="p-4 text-center">Действует до</th><th className="p-4 text-center">Статус</th><th className="p-4 text-right">Действия</th></tr></thead>
                <tbody>
                  {licenses.map(l => (
                    <tr key={l.id} className="border-b last:border-0 hover:bg-gray-50 text-sm">
                      <td className="p-4 font-bold">{l.client_name}</td>
                      <td className="p-4 text-center uppercase text-xs font-bold text-indigo-600">{l.plan}</td>
                      <td className="p-4 text-center">{new Date(l.expires_at).toLocaleDateString('ru')}</td>
                      <td className="p-4 text-center"><span className={`px-2 py-1 rounded text-xs font-bold ${l.is_active ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>{l.is_active ? 'Активна' : 'Отключена'}</span></td>
                      <td className="p-4 text-right flex justify-end gap-2">
                        <button onClick={() => copyToClipboard(l.license_key)} className="text-blue-600 hover:underline">Копировать</button>
                        <button onClick={() => handleToggleLicense(l.id)} className="text-orange-500 hover:underline">{l.is_active ? 'Отключить' : 'Включить'}</button>
                        <button onClick={() => handleDeleteLicense(l.id)} className="text-red-500 hover:underline">Удалить</button>
                      </td>
                    </tr>
                  ))}
                  {licenses.length === 0 && <tr><td colSpan="5" className="p-10 text-center text-gray-500">Вы еще не выдавали лицензии</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'ads' && isOwner && viewAs === 'owner' && (
        <div>
          <div className="bg-white p-4 sm:p-6 rounded-lg shadow mb-6">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <div>
                <h2 className="text-xl font-bold">Рекламные баннеры в панели</h2>
                <p className="text-sm text-gray-500 mt-1 max-w-2xl">
                  Баннер виден тарифам Free, Starter и Pro на всех вкладках, поверх контента. Business ваш баннер не видит.
                  Клик засчитывается один раз в сутки на инстанс; за клик клиенту начисляются бонусные баллы.
                </p>
              </div>
              <button onClick={() => openAdEditor()} className="w-full sm:w-auto bg-amber-500 hover:bg-amber-600 text-white px-5 py-2.5 rounded-lg font-bold shadow transition">+ Создать баннер</button>
            </div>
            <div className="mt-4 grid sm:grid-cols-3 gap-3 text-xs">
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-amber-800"><b>1 балл = $0.10</b><br />скидка при апгрейде</div>
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-amber-800"><b>2 клика в день</b><br />на одну кампанию с инстанса</div>
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-amber-800"><b>10 баллов в день</b><br />общий лимит на инстанс</div>
            </div>
            <div className="mt-3 text-xs text-gray-500">
              Проверить внешний вид: переключите «Просмотр как» → Free на панели инструментов. Баннер появится над содержимым вкладки.
            </div>
          </div>

          <div className="bg-white rounded-lg shadow overflow-x-auto">
            <table className="w-full text-left min-w-[900px]">
              <thead><tr className="bg-gray-50 text-sm">
                <th className="p-4">Баннер</th>
                <th className="p-4 text-center">Тарифы</th>
                <th className="p-4 text-center">Показы</th>
                <th className="p-4 text-center">Клики</th>
                <th className="p-4 text-center">CTR</th>
                <th className="p-4 text-center">Баллы</th>
                <th className="p-4 text-center">Статус</th>
                <th className="p-4 text-right">Действия</th>
              </tr></thead>
              <tbody>
                {adCampaigns.map(c => (
                  <tr key={c.id} className="border-b last:border-0 hover:bg-gray-50 text-sm align-top">
                    <td className="p-4">
                      <div className="font-bold">{c.name || c.title}</div>
                      <div className="text-xs text-gray-500 max-w-[260px] truncate" title={c.title}>{c.title}</div>
                      <div className="text-[11px] text-gray-400 truncate max-w-[260px]" title={c.target_url}>{c.target_url}</div>
                    </td>
                    <td className="p-4 text-center text-xs uppercase font-bold text-indigo-600">{(c.audience_plans || []).join(', ')}</td>
                    <td className="p-4 text-center">{c.impressions_unique || 0}</td>
                    <td className="p-4 text-center">{c.clicks_unique || 0}</td>
                    <td className="p-4 text-center">{c.ctr || 0}%</td>
                    <td className="p-4 text-center">{c.points_awarded || 0}</td>
                    <td className="p-4 text-center">
                      <button onClick={() => handleToggleAd(c)} className={`px-2.5 py-1 rounded-full text-xs font-bold ${c.is_active ? 'bg-green-100 text-green-700' : 'bg-gray-200 text-gray-600'}`}>{c.is_active ? 'Включён' : 'Выключен'}</button>
                    </td>
                    <td className="p-4 text-right whitespace-nowrap">
                      <button onClick={() => openAdEditor(c)} className="text-blue-600 hover:underline mr-3">Изменить</button>
                      <button onClick={() => openAdStats(c)} className="text-indigo-600 hover:underline mr-3">Статистика</button>
                      <button onClick={() => handleDeleteAd(c)} className="text-red-500 hover:underline">Удалить</button>
                    </td>
                  </tr>
                ))}
                {adCampaigns.length === 0 && <tr><td colSpan="8" className="p-10 text-center text-gray-500">Баннеров пока нет. Создайте первый — он появится у тарифов Free / Starter / Pro.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'trash' && (
        <div>
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-4 gap-4">
            <h2 className="text-xl font-bold text-gray-700">Удаленные посты</h2>
            {trashPosts.length > 0 && <button onClick={handleEmptyTrash} className="w-full sm:w-auto bg-red-600 text-white px-4 py-2 rounded shadow text-sm font-bold">🗑 Очистить корзину</button>}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {trashPosts.map(post => (
              <div key={post.id} className="bg-gray-50 rounded-lg shadow-sm border border-gray-200 overflow-hidden flex flex-col opacity-80">
                {post.media_count > 0 ? (
                  <div className="h-48 bg-gray-200 relative grayscale">{post.media[0].type === 'video' ? <video src={getMediaUrl(post.media[0].key)} className="w-full h-full object-cover" controls /> : <img src={getMediaUrl(post.media[0].key)} className="w-full h-full object-cover" />}</div>
                ) : <div className="h-24 bg-gray-100 flex items-center justify-center text-gray-400">Без медиа</div>}
                <div className="p-4 flex-grow flex flex-col">
                  <div className="flex justify-between items-center mb-2"><span className="text-sm font-medium text-gray-500">@{post.source}</span><span className={`text-xs px-2 py-1 rounded-full font-bold uppercase bg-red-100 text-red-800`}>DELETED</span></div>
                  <p className="text-gray-600 text-sm flex-grow line-clamp-4 whitespace-pre-wrap">{post.text || 'Без текста'}</p>
                  <div className="mt-4 flex gap-2">
                    <button onClick={() => handleAction(post.id, 'restore')} className="flex-1 bg-green-500 text-white py-2 rounded text-sm">♻️ Восстановить</button>
                    <button onClick={() => handleAction(post.id, 'purge')} className="flex-1 bg-gray-600 text-white py-2 rounded text-sm">❌ Удалить</button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'sources' && (
        <div className="max-w-5xl mx-auto">
          <div className="bg-white p-4 sm:p-6 rounded-lg shadow mb-8">
            <h2 className="text-xl font-bold mb-4">Добавить канал</h2>
            <div className="bg-blue-50 text-blue-800 p-4 rounded-lg mb-4 text-sm"><p className="font-bold mb-1">💡 Как добавить приватный канал?</p><p>Перешли любое сообщение из этого канала в чат с ботом <b>@tel_forw_bot</b> или вставьте сюда пригласительную ссылку вида <b>https://t.me/+...</b> — аккаунт-сборщик должен состоять в канале.</p></div>
            <form onSubmit={handleAddSource} className="flex flex-col sm:flex-row gap-2">
              <input type="text" placeholder="@channel_name, https://t.me/+... или -100..." className="w-full sm:flex-grow p-3 border rounded-lg outline-none" value={newSourceInput} onChange={e => setNewSourceInput(e.target.value)} disabled={addingSource || sourcesLimitReached} />
              <button type="submit" disabled={addingSource || sourcesLimitReached} className="w-full sm:w-auto bg-blue-600 text-white px-6 py-3 rounded-lg font-bold disabled:opacity-50">Добавить</button>
            </form>
            {sourcesLimitReached && <p className="text-red-500 text-sm mt-2 font-medium">Достигнут лимит источников для тарифа '{license?.plan}' ({maxSources}).</p>}
          </div>
          <div className="bg-white p-4 sm:p-6 rounded-lg shadow mb-8">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-xl font-bold">Целевые каналы</h2>
              <span className="text-sm text-gray-500">{targets.length}{maxTargets === -1 ? '' : ` / ${maxTargets}`}</span>
            </div>
            <p className="text-sm text-gray-500 mb-4">Каналы, в которые публикуются посты. Бот должен быть администратором канала. Каждому источнику можно назначить свой канал.</p>
            <form onSubmit={handleAddTarget} className="flex flex-col sm:flex-row gap-2">
              <input type="text" placeholder="@channel_name или -100..." className="w-full sm:flex-grow p-3 border rounded-lg outline-none" value={newTargetInput} onChange={e => setNewTargetInput(e.target.value)} disabled={addingTarget || targetsLimitReached} />
              <button type="submit" disabled={addingTarget || targetsLimitReached} className="w-full sm:w-auto bg-indigo-600 text-white px-6 py-3 rounded-lg font-bold disabled:opacity-50">Добавить</button>
            </form>
            {targetsLimitReached && <p className="text-red-500 text-sm mt-2 font-medium">Достигнут лимит целевых каналов для тарифа '{license?.plan}' ({maxTargets}).</p>}
            {targets.length > 0 && (
              <div className="mt-4 divide-y border rounded-lg">
                {targets.map(t => (
                  <div key={t.id} className="flex items-center justify-between gap-3 p-3">
                    <div className="min-w-0">
                      <div className="font-bold break-words">{t.title}</div>
                      <div className="text-xs text-gray-500 break-all">@{t.username}</div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button onClick={() => handleToggleTarget(t.id)} className={`px-3 py-1 rounded-full text-xs font-bold ${t.enabled ? 'bg-green-100 text-green-800' : 'bg-gray-200 text-gray-600'}`}>{t.enabled ? 'Активен' : 'Отключен'}</button>
                      <button onClick={() => handleDeleteTarget(t.id)} className="text-red-500 text-sm font-medium">Удалить</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="bg-white rounded-lg shadow overflow-hidden">
            <h2 className="text-xl font-bold p-4 border-b">Активные источники</h2>

            {/* Мобильный вид: карточки вместо широкой таблицы */}
            <div className="md:hidden divide-y">
              {sources.map(src => (
                <div key={src.id} className="p-4 flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-bold break-words">{src.title}</div>
                      <div className="text-sm text-gray-500 break-all">@{src.username}</div>
                    </div>
                    <button onClick={() => handleToggleSource(src.id)} className={`shrink-0 px-3 rounded-full text-xs font-bold min-h-[36px] flex items-center ${src.enabled ? 'bg-green-100 text-green-800' : 'bg-gray-200 text-gray-600'}`}>{src.enabled ? 'Активен' : 'Отключен'}</button>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="flex items-center gap-2 text-sm">
                      <input type="checkbox" checked={src.auto_publish || false} onChange={(e) => handleToggleAutoPublish(src, e.target.checked)} className="w-5 h-5 cursor-pointer accent-indigo-600" />
                      Авто-публикация
                    </label>
                    {src.auto_publish && <select value={src.auto_template_id || ""} onChange={(e) => handleSetAutoTemplate(src, e.target.value)} className="text-xs p-1.5 border rounded flex-grow"><option value="">-- Без шаблона --</option>{templates.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select>}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-gray-600 shrink-0">Публиковать в:</span>
                    <select value={src.target_channel_id || ""} onChange={(e) => handleSetSourceTarget(src, e.target.value)} className="text-xs p-1.5 border rounded flex-grow min-w-0">
                      <option value="">По умолчанию</option>
                      {targets.filter(t => t.enabled || t.id === src.target_channel_id).map(t => <option key={t.id} value={t.id}>{t.title}</option>)}
                    </select>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex gap-4">
                      <button onClick={() => setEditingSource(src)} className="text-blue-600 text-sm font-medium min-h-[40px] flex items-center">📎 Шаблоны ({src.templates?.length || 0})</button>
                      <button onClick={() => openPipeline(src)} className={`text-sm font-medium min-h-[40px] flex items-center ${src.pipeline_json ? 'text-purple-600 font-bold' : 'text-gray-500'}`}>🧠 Цепочка</button>
                    </div>
                    <button onClick={() => handleDeleteSource(src.id)} className="text-red-500 text-sm font-medium px-3 min-h-[40px] flex items-center">Удалить</button>
                  </div>
                </div>
              ))}
            </div>

            {/* Десктоп: таблица */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left min-w-[950px]">
                <thead><tr className="bg-gray-50 text-sm"><th className="p-4">Название</th><th className="p-4 text-center">Статус</th><th className="p-4 text-center">Авто-публикация</th><th className="p-4">Целевой канал</th><th className="p-4 text-center">Цепочка / Шаблоны</th><th className="p-4 text-right">Действия</th></tr></thead>
                <tbody>
                  {sources.map(src => (
                    <tr key={src.id} className="border-b last:border-0 hover:bg-gray-50">
                      <td className="p-4"><div className="font-bold">{src.title}</div><div className="text-sm text-gray-500">@{src.username}</div></td>
                      <td className="p-4 text-center"><button onClick={() => handleToggleSource(src.id)} className={`px-3 py-1 rounded-full text-xs font-bold ${src.enabled ? 'bg-green-100 text-green-800' : 'bg-gray-200 text-gray-600'}`}>{src.enabled ? 'Активен' : 'Отключен'}</button></td>
                      <td className="p-4 text-center">
                        <div className="flex flex-col items-center gap-1">
                          <input type="checkbox" checked={src.auto_publish || false} onChange={(e) => handleToggleAutoPublish(src, e.target.checked)} className="w-5 h-5 cursor-pointer accent-indigo-600" />
                          {src.auto_publish && <select value={src.auto_template_id || ""} onChange={(e) => handleSetAutoTemplate(src, e.target.value)} className="text-xs p-1 border rounded w-full mt-1"><option value="">-- Без шаблона --</option>{templates.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select>}
                        </div>
                      </td>
                      <td className="p-4">
                        <select value={src.target_channel_id || ""} onChange={(e) => handleSetSourceTarget(src, e.target.value)} className="text-xs p-1.5 border rounded w-full max-w-[180px]">
                          <option value="">По умолчанию</option>
                          {targets.filter(t => t.enabled || t.id === src.target_channel_id).map(t => <option key={t.id} value={t.id}>{t.title}</option>)}
                        </select>
                      </td>
                      <td className="p-4 text-center flex justify-center gap-2">
                        <button onClick={() => setEditingSource(src)} className="text-blue-600 text-sm font-medium hover:underline">📎 ({src.templates?.length || 0})</button>
                        <button onClick={() => openPipeline(src)} className={`text-sm font-medium hover:underline ${src.pipeline_json ? 'text-purple-600 font-bold' : 'text-gray-500'}`}>🧠 Цепочка</button>
                      </td>
                      <td className="p-4 text-right"><button onClick={() => handleDeleteSource(src.id)} className="text-red-500 text-sm font-medium">Удалить</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'templates' && (
        <div className="flex flex-col lg:flex-row gap-6">
          <div className="w-full lg:w-1/4 bg-white p-4 rounded shadow h-fit">
            <h2 className="text-lg font-bold mb-4">Папки</h2>
            <ul className="mb-4 space-y-1">
              <li><button onClick={() => setActiveFolder(null)} className={`w-full text-left px-3 py-2 rounded ${activeFolder === null ? 'bg-blue-100 font-bold text-blue-800' : 'hover:bg-gray-100'}`}>Все шаблоны</button></li>
              {folders.map(f => <li key={f.id} className="flex justify-between items-center group"><button onClick={() => setActiveFolder(f.id)} className={`flex-grow text-left px-3 py-2 rounded ${activeFolder === f.id ? 'bg-blue-100 font-bold text-blue-800' : 'hover:bg-gray-100'}`}>📁 {f.name}</button><button onClick={() => handleDeleteFolder(f.id)} className="text-red-400 opacity-0 group-hover:opacity-100 px-2">✕</button></li>)}
            </ul>
            <form onSubmit={handleCreateFolder} className="flex gap-1"><input placeholder="Новая папка" className="border p-1 text-sm rounded w-full" value={newFolderName} onChange={e => setNewFolderName(e.target.value)} /><button type="submit" className="bg-gray-200 px-3 rounded text-sm font-bold">+</button></form>
          </div>
          <div className="w-full lg:w-3/4 flex flex-col xl:flex-row gap-6">
            <div className="w-full xl:w-1/2">
              <h2 className="text-lg font-bold mb-4">Создать шаблон</h2>
              <form onSubmit={handleCreateTemplate} className="bg-white p-4 rounded shadow flex flex-col gap-3">
                <input placeholder="Название" className="p-2 border rounded" value={newTemplate.name} onChange={e => setNewTemplate({...newTemplate, name: e.target.value})} required />
                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1">Текст шаблона</label>
                  <RichTextEditor value={newTemplate.text} onChange={text => setNewTemplate(prev => ({ ...prev, text }))} />
                </div>
                <select className="p-2 border rounded" value={newTemplate.attach_mode} onChange={e => setNewTemplate({...newTemplate, attach_mode: e.target.value})}><option value="append">В конец</option><option value="prepend">В начало</option></select>
                <select className="p-2 border rounded" value={newTemplate.folder_id} onChange={e => setNewTemplate({...newTemplate, folder_id: e.target.value})}><option value="">-- Без папки --</option>{folders.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}</select>
                <div className="border-t pt-3 mt-1"><label className="block text-xs font-bold text-gray-600 mb-1">Медиа шаблона</label><input type="file" onChange={handleUploadTemplateMedia} disabled={tplUploading} className="block w-full text-xs" /></div>
                <button type="button" onClick={() => { setLibTargetType('template'); setShowLibSelector(true); }} className="text-xs bg-purple-100 hover:bg-purple-200 text-purple-700 px-3 py-1.5 rounded-lg font-bold transition mt-1">📁 Из библиотеки</button>
                <button type="submit" className="bg-blue-600 text-white py-2 rounded font-bold mt-2">Создать</button>
              </form>
            </div>
            <div className="w-full xl:w-1/2">
              <h2 className="text-lg font-bold mb-4">{activeFolder ? folders.find(f => f.id === activeFolder)?.name : "Все шаблоны"}</h2>
              <div className="flex flex-col gap-3 max-h-[60vh] overflow-y-auto pr-2">
                {filteredTemplates.map(t => (
                  <div key={t.id} className="bg-white p-3 rounded shadow flex flex-col justify-between">
                    <div className="flex justify-between items-start">
                      <div><h3 className="font-bold">{t.name}</h3><p className="text-sm text-gray-600 mt-1 whitespace-pre-wrap">{stripHtml(t.text)}</p></div>
                      <div className="flex gap-2"><button onClick={() => openEditTemplate(t)} className="text-blue-500 text-sm font-medium">✏️</button><button onClick={() => handleDeleteTemplate(t.id)} className="text-red-500 text-sm font-medium">Удалить</button></div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'metrics' && metrics && (
        <div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 mb-8">
            <div className="bg-white p-6 rounded-lg shadow border-t-4 border-blue-500"><p className="text-gray-500 text-sm font-bold uppercase">Всего</p><p className="text-4xl font-bold text-gray-800 mt-2">{metrics.summary.total}</p></div>
            <div className="bg-white p-6 rounded-lg shadow border-t-4 border-green-500"><p className="text-gray-500 text-sm font-bold uppercase">Опубликовано</p><p className="text-4xl font-bold text-green-600 mt-2">{metrics.summary.published}</p></div>
            <div className="bg-white p-6 rounded-lg shadow border-t-4 border-red-500"><p className="text-gray-500 text-sm font-bold uppercase">Удалено</p><p className="text-4xl font-bold text-red-600 mt-2">{metrics.summary.deleted}</p></div>
            <div className="bg-white p-6 rounded-lg shadow border-t-4 border-yellow-500"><p className="text-gray-500 text-sm font-bold uppercase">В очереди</p><p className="text-4xl font-bold text-yellow-600 mt-2">{metrics.summary.pending}</p></div>
          </div>
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-4 gap-4">
            <h2 className="text-2xl font-bold">Эффективность источников</h2>
            <button onClick={handleClearChannel} disabled={clearing} className="w-full sm:w-auto bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded shadow text-sm font-bold disabled:opacity-50">{clearing ? 'Очистка...' : '🧹 Очистить канал'}</button>
          </div>
          <div className="bg-white rounded-lg shadow overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[600px]">
              <thead><tr className="bg-gray-100 text-gray-600 text-sm uppercase"><th className="p-4 border-b">Канал</th><th className="p-4 border-b text-center">Всего</th><th className="p-4 border-b text-center text-green-600">Опубл.</th><th className="p-4 border-b text-center text-red-600">Удалено</th><th className="p-4 border-b text-center">КПД</th></tr></thead>
              <tbody>{metrics.sources.map((src, idx) => (<tr key={idx} className="hover:bg-gray-50 border-b last:border-0"><td className="p-4 font-medium">{src.source === '@manual' ? '✍️ Ручные' : src.source}</td><td className="p-4 text-center">{src.total}</td><td className="p-4 text-center font-bold text-green-600">{src.published}</td><td className="p-4 text-center font-bold text-red-600">{src.deleted}</td><td className="p-4 text-center"><div className="flex items-center justify-center gap-2"><span className="font-bold text-lg w-12">{src.efficiency}%</span><div className="w-16 sm:w-32 bg-gray-200 rounded-full h-2.5"><div className={`h-2.5 rounded-full ${src.efficiency > 70 ? 'bg-green-500' : src.efficiency > 40 ? 'bg-yellow-400' : 'bg-red-500'}`} style={{ width: `${src.efficiency}%` }}></div></div></div></td></tr>))}</tbody>
            </table>
          </div>
        </div>
      )}

      {analyticsEnabled && activeTab === 'analytics' && (
        <div>
          <div className="mb-6">
            <h2 className="text-2xl font-bold mb-2">Аналитика сайта (Umami)</h2>
            <p className="text-gray-600 mb-4">Настройте сбор статистики посещаемости вашего Telegram-канала или сайта.</p>
          </div>
          <div className="bg-white p-6 rounded-lg shadow border border-gray-200 mb-6">
            <h3 className="text-lg font-bold mb-4">Настройка Umami</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">Website ID (Umami)</label>
                <input type="text" className="w-full p-3 border rounded-lg" placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" 
                  value={umamiWebsiteId || ''} onChange={e => setUmamiWebsiteId(e.target.value)} />
                <p className="text-sm text-gray-500 mt-1">Получите Website ID в Umami: <a href="https://plausibl.duckdns.org" target="_blank" rel="noopener" className="text-blue-600 hover:underline">plausibl.duckdns.org</a> → Websites → скопируйте ID</p>
              </div>
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">Umami URL</label>
                <input type="text" className="w-full p-3 border rounded-lg" 
                  value={umamiUrl || 'https://plausibl.duckdns.org'} onChange={e => setUmamiUrl(e.target.value)} />
                <p className="text-sm text-gray-500 mt-1">URL вашего Umami инстанса (обычно https://plausibl.duckdns.org)</p>
              </div>
              <button onClick={saveUmamiSettings} className="bg-green-600 hover:bg-green-700 text-white px-6 py-2 rounded-lg font-bold">
                Сохранить настройки
              </button>
            </div>
          </div>
          <div className="bg-blue-50 p-4 rounded-lg border border-blue-200">
            <h4 className="font-bold text-blue-800 mb-2">Как подключить аналитику:</h4>
            <ol className="list-decimal list-inside space-y-2 text-sm text-blue-700">
              <li>Зайдите в <a href="https://plausibl.duckdns.org" target="_blank" rel="noopener" className="underline">Umami</a> (логин: admin / admin123)</li>
              <li>Нажмите "Add Website" → название "TG Forwarder", домен ваш_канал.duckdns.org</li>
              <li>Скопируйте Website ID (UUID)</li>
              <li>Вставьте ID выше и нажмите "Сохранить настройки"</li>
              <li>Скрипт автоматически подключится к вашему каналу/сайту</li>
            </ol>
          </div>
        </div>
      )}

      {analyticsEnabled && activeTab === 'partners' && (
        <div>
          <div className="mb-6">
            <h2 className="text-2xl font-bold mb-2">Партнёрские ссылки</h2>
            <p className="text-gray-600 mb-4">Создавайте трекинговые ссылки для партнёрских лендингов и следите за кликами.</p>
          </div>
          <div className="bg-white p-6 rounded-lg shadow border border-gray-200 mb-6">
            <h3 className="text-lg font-bold mb-4">Создать новый партнёрский лендинг</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">Название</label>
                <input type="text" className="w-full p-3 border rounded-lg" placeholder="Например: Partner Landing 1" 
                  value={newPartnerName || ''} onChange={e => setNewPartnerName(e.target.value)} />
              </div>
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">URL лендинга</label>
                <input type="text" className="w-full p-3 border rounded-lg" placeholder="https://partner.example.com/landing" 
                  value={newPartnerUrl || ''} onChange={e => setNewPartnerUrl(e.target.value)} />
              </div>
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">Postback URL (опционально)</label>
                <input type="text" className="w-full p-3 border rounded-lg" placeholder="https://partner.com/postback" 
                  value={newPartnerPostbackUrl || ''} onChange={e => setNewPartnerPostbackUrl(e.target.value)} />
              </div>
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">Секрет для постбэка (опционально)</label>
                <input type="text" className="w-full p-3 border rounded-lg" placeholder="secret_key" 
                  value={newPartnerSecret || ''} onChange={e => setNewPartnerSecret(e.target.value)} />
              </div>
              <button onClick={createPartner} className="bg-purple-600 hover:bg-purple-700 text-white px-6 py-2 rounded-lg font-bold">
                Создать лендинг
              </button>
            </div>
          </div>
          <div className="bg-white p-6 rounded-lg shadow border border-gray-200 mb-6">
            <h3 className="text-lg font-bold mb-4">Список партнёрских лендингов</h3>
            {partners.length === 0 ? (
              <p className="text-gray-500 text-center py-8">Лендингов пока нет. Создайте первый выше.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[800px]">
                  <thead><tr className="bg-gray-100 text-gray-600 text-sm uppercase"><th className="p-4">Название</th><th className="p-4">URL</th><th className="p-4 text-center">Статус</th><th className="p-4 text-center">Клики</th><th className="p-4">Трекинг URL</th><th className="p-4 text-right">Действия</th></tr></thead>
                  <tbody>
                    {partners.map(p => (
                      <tr key={p.id} className="border-b last:border-0 hover:bg-gray-50">
                        <td className="p-4 font-medium">{p.name}</td>
                        <td className="p-4 text-blue-600 hover:underline">{p.url}</td>
                        <td className="p-4 text-center"><span className={`px-3 py-1 rounded-full text-xs font-bold ${p.is_active ? 'bg-green-100 text-green-800' : 'bg-gray-200 text-gray-600'}`}>{p.is_active ? 'Активен' : 'Отключен'}</span></td>
                        <td className="p-4 text-center font-bold">{p.clicks_count}</td>
                        <td className="p-4">
                          <div className="flex items-center gap-2">
                            <code className="text-xs bg-gray-100 px-2 py-1 rounded break-all">{p.tracking_url}</code>
                            <button onClick={() => copyToClipboard(p.tracking_url)} className="shrink-0 text-xs bg-gray-100 hover:bg-gray-200 text-gray-700 px-2 py-1 rounded font-bold transition" title="Скопировать ссылку">Копировать</button>
                          </div>
                        </td>
                        <td className="p-4 text-right flex justify-end gap-2">
                          <button onClick={() => openPartnerStats(p)} className="text-purple-600 hover:underline text-sm">Статистика</button>
                          <button onClick={() => handleEditPartner(p)} className="text-blue-600 hover:underline text-sm">Редактировать</button>
                          <button onClick={() => handleTogglePartner(p)} className={`text-sm ${p.is_active ? 'text-gray-600' : 'text-green-600'} hover:underline`}>{p.is_active ? 'Отключить' : 'Включить'}</button>
                          <button onClick={() => handleDeletePartner(p.id)} className="text-red-600 hover:underline text-sm">Удалить</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* МОДАЛКА РЕДАКТИРОВАНИЯ ПАРТНЁРА */}
      <Modal isOpen={!!editingPartner} onClose={() => setEditingPartner(null)} title="Редактировать партнёрский лендинг">
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-bold text-gray-700 mb-1">Название</label>
            <input type="text" className="w-full p-3 border rounded-lg" placeholder="Например: Partner Landing 1"
              value={editPartnerName || ''} onChange={e => setEditPartnerName(e.target.value)} />
          </div>
          <div>
            <label className="block text-sm font-bold text-gray-700 mb-1">URL лендинга</label>
            <input type="text" className="w-full p-3 border rounded-lg" placeholder="https://partner.example.com/landing"
              value={editPartnerUrl || ''} onChange={e => setEditPartnerUrl(e.target.value)} />
          </div>
          <div>
            <label className="block text-sm font-bold text-gray-700 mb-1">Postback URL (опционально)</label>
            <input type="text" className="w-full p-3 border rounded-lg" placeholder="https://partner.com/postback"
              value={editPartnerPostbackUrl || ''} onChange={e => setEditPartnerPostbackUrl(e.target.value)} />
          </div>
          <div>
            <label className="block text-sm font-bold text-gray-700 mb-1">Секрет для постбэка (опционально)</label>
            <input type="text" className="w-full p-3 border rounded-lg" placeholder="secret_key"
              value={editPartnerSecret || ''} onChange={e => setEditPartnerSecret(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button onClick={() => setEditingPartner(null)} className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg font-bold transition">Отмена</button>
            <button onClick={savePartner} className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg font-bold transition">Сохранить</button>
          </div>
        </div>
      </Modal>

      {/* МОДАЛКА СТАТИСТИКИ ПАРТНЁРА */}
      <Modal isOpen={!!statsPartner} onClose={() => { setStatsPartner(null); setPartnerStats(null); }} title={`Статистика: ${statsPartner?.name || ''}`} maxWidth="max-w-4xl">
        {statsLoading || !partnerStats ? (
          <p className="text-center text-gray-500 py-10">{statsLoading ? 'Загрузка...' : 'Нет данных'}</p>
        ) : (
          <div className="space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                ['Всего кликов', partnerStats.total_clicks],
                ['Уникальных', partnerStats.unique_visitors],
                ['Первый клик', fmtDateTime(partnerStats.first_click)],
                ['Последний клик', fmtDateTime(partnerStats.last_click)],
              ].map(([label, val]) => (
                <div key={label} className="bg-gray-50 border rounded-xl p-3">
                  <div className="text-xs text-gray-500 font-bold uppercase">{label}</div>
                  <div className="text-lg font-bold text-gray-900 mt-1 break-words">{val}</div>
                </div>
              ))}
            </div>

            <div>
              <h4 className="text-sm font-bold text-gray-700 mb-2">Трекинг-ссылка</h4>
              <div className="flex items-center gap-2">
                <code className="text-xs bg-gray-100 px-2 py-1.5 rounded break-all flex-grow">{partnerStats.partner.tracking_url}</code>
                <button onClick={() => copyToClipboard(partnerStats.partner.tracking_url)} className="shrink-0 text-xs bg-gray-100 hover:bg-gray-200 text-gray-700 px-3 py-1.5 rounded font-bold transition">Копировать</button>
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              {[
                ['По utm_source', partnerStats.by_source],
                ['По utm_campaign', partnerStats.by_campaign],
                ['По utm_medium', partnerStats.by_medium],
                ['По рефереру', partnerStats.by_referrer],
              ].map(([title, rows]) => (
                <div key={title} className="border rounded-lg overflow-hidden">
                  <div className="bg-gray-50 px-3 py-2 text-sm font-bold text-gray-700">{title}</div>
                  <div className="divide-y">
                    {(!rows || rows.length === 0) ? (
                      <div className="px-3 py-3 text-sm text-gray-400">Нет данных</div>
                    ) : rows.slice(0, 10).map((r, i) => (
                      <div key={i} className="flex justify-between gap-2 px-3 py-2 text-sm">
                        <span className="truncate" title={r.value}>{r.value}</span>
                        <span className="font-bold shrink-0">{r.count}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div>
              <h4 className="text-sm font-bold text-gray-700 mb-2">Клики по дням (30 дней)</h4>
              {partnerStats.by_day.length === 0 ? (
                <p className="text-sm text-gray-400">Нет данных за 30 дней</p>
              ) : (
                <div className="space-y-1">
                  {partnerStats.by_day.map(d => (
                    <div key={d.date} className="flex items-center gap-2 text-xs">
                      <span className="w-16 text-gray-500 shrink-0">{d.date?.slice(5)}</span>
                      <div className="flex-grow bg-gray-100 rounded h-4 overflow-hidden">
                        <div className="bg-purple-500 h-full" style={{ width: `${Math.round(d.count * 100 / Math.max(1, ...partnerStats.by_day.map(x => x.count)))}%` }}></div>
                      </div>
                      <span className="w-8 text-right font-bold">{d.count}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h4 className="text-sm font-bold text-gray-700 mb-2">Последние клики</h4>
              {partnerStats.recent.length === 0 ? (
                <p className="text-sm text-gray-400">Кликов пока нет</p>
              ) : (
                <div className="overflow-x-auto border rounded-lg">
                  <table className="w-full text-left text-sm">
                    <thead><tr className="bg-gray-100 text-gray-600 text-xs uppercase"><th className="p-2">Дата</th><th className="p-2">Источник</th><th className="p-2">Кампания</th><th className="p-2">Реферер</th></tr></thead>
                    <tbody>
                      {partnerStats.recent.map(c => (
                        <tr key={c.id} className="border-b last:border-0">
                          <td className="p-2 whitespace-nowrap">{fmtDateTime(c.created_at)}</td>
                          <td className="p-2">{c.utm_source || '—'}</td>
                          <td className="p-2">{c.utm_campaign || '—'}</td>
                          <td className="p-2 max-w-[240px] truncate" title={c.referrer || ''}>{c.referrer || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* МОДАЛКА РЕДАКТОРА ПОСТА */}
      <Modal isOpen={!!editingPost} onClose={closeEditor} title={`Пост #${editingPost?.id}`} maxWidth="max-w-3xl">
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500 bg-gray-50 p-2.5 rounded-lg border">
            <span>🕓 Пришёл: <b className="text-gray-700">{fmtDateTime(editingPost?.created_at)}</b></span>
            <span className="text-gray-300">|</span>
            <span>Источник: <b className="text-gray-700">{editingPost?.source === 'manual' ? 'ручной пост' : `@${editingPost?.source || '—'}`}</b></span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 bg-rose-50 border border-rose-100 p-3 rounded-lg">
            <div>
              <div className="text-xs font-bold text-rose-800">🚫 Не публиковать</div>
              <p className="text-[11px] text-rose-600">Пост останется в очереди, авто-публикация пропущена. Ручная публикация доступна кнопкой «Опубликовать».</p>
            </div>
            <button onClick={toggleSkipPublish} className={`text-xs px-3 py-1.5 rounded font-bold transition ${editingPost?.skip_publish ? 'bg-white hover:bg-rose-100 text-rose-700 border border-rose-200' : 'bg-rose-600 hover:bg-rose-700 text-white'}`}>
              {editingPost?.skip_publish ? 'Снять запрет' : 'Запретить'}
            </button>
          </div>
          <div>
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-2 gap-2">
              <label className="text-sm font-bold text-gray-700">Медиа ({editingPost?.media?.length || 0})</label>
              <div className="flex gap-2">
                <button onClick={() => handleRefetch(editingPost.id)} disabled={refetching} className="text-xs bg-gray-100 hover:bg-gray-200 text-gray-700 px-3 py-1.5 rounded-lg font-bold transition disabled:opacity-50">{refetching ? '...' : '🔄 Заново'}</button>
                <button onClick={() => setShowLibSelector(true)} className="text-xs bg-purple-100 hover:bg-purple-200 text-purple-700 px-3 py-1.5 rounded-lg font-bold transition">📁 Из библиотеки</button>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {editingPost?.media?.map(m => (
                <div key={m.id} className="relative w-20 h-20 border rounded-lg group bg-gray-100 overflow-hidden">
                  {m.type === 'video' ? <video src={getMediaUrl(m.key)} className="w-full h-full object-cover" controls /> : <img src={getMediaUrl(m.key)} className="w-full h-full object-cover" />}
                  <div className="absolute top-1 right-1 flex opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition z-10">
                    <button onClick={() => handleDeleteMedia(m.id)} className="bg-red-500/90 hover:bg-red-600 text-white w-6 h-6 flex items-center justify-center text-xs rounded-md shadow">✕</button>
                  </div>
                </div>
              ))}
            </div>
            <input type="file" onChange={handleUploadMedia} disabled={uploading} className="mt-2 block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100" />
          </div>

          <div className="bg-purple-50 p-4 rounded-xl border border-purple-100">
            <label className="block text-sm font-bold text-purple-800 mb-2">📎 Шаблоны поста</label>
            <div className="flex flex-col gap-2 mb-2">
              {editingPost?.templates?.map(t => (
                <div key={t.id} className="flex justify-between items-center bg-white p-2 rounded shadow-sm text-sm">
                  <span>{t.name} ({t.mode})</span>
                  <button onClick={() => handleDetachTemplate(t.id)} className="text-red-500 font-bold px-2">&times;</button>
                </div>
              ))}
            </div>
            <div className="flex gap-2 flex-col sm:flex-row">
              <select className="border rounded-lg p-2 text-sm flex-grow outline-none focus:ring-2 focus:ring-purple-500" value={selectedTemplate} onChange={e => setSelectedTemplate(e.target.value)}><option value="">-- Выбрать --</option>{templates.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
              <button onClick={handleAttachTemplate} className="bg-purple-600 hover:bg-purple-700 text-white px-4 py-2 rounded-lg text-sm font-bold w-full sm:w-auto transition">+ Добавить</button>
            </div>
          </div>

          <div className="bg-emerald-50 p-4 rounded-xl border border-emerald-200">
            <label className="block text-sm font-bold text-emerald-800 mb-2">🎨 Генерация картинки</label>
            <div className="flex flex-wrap gap-2 mb-2">
              <select value={imageModel} onChange={e => setImageModel(e.target.value)} className="border rounded-lg p-1.5 text-sm outline-none focus:ring-2 focus:ring-emerald-500">{imageModels.map(m => <option key={m} value={m}>{m}</option>)}</select>
              <select value={`${imageWidth}x${imageHeight}`} onChange={e => { const [w, h] = e.target.value.split('x').map(Number); setImageWidth(w); setImageHeight(h); }} className="border rounded-lg p-1.5 text-sm outline-none focus:ring-2 focus:ring-emerald-500">
                <option value="1080x1080">Квадрат 1080×1080</option><option value="1080x1350">Портрет 1080×1350</option><option value="1920x1080">Альбом 1920×1080</option>
              </select>
              <input type="number" placeholder="Seed" className="border rounded-lg p-1.5 text-sm w-28 outline-none focus:ring-2 focus:ring-emerald-500" value={imageSeed} onChange={e => setImageSeed(e.target.value)} />
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input placeholder="Промпт для картинки..." className="flex-grow p-2 border rounded-lg text-sm outline-none focus:ring-2 focus:ring-emerald-500" value={imagePrompt} onChange={e => setImagePrompt(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !imageGenerating) { e.preventDefault(); handleGenerateImage(); } }} disabled={imageGenerating} />
              <button onClick={() => handleGenerateImage()} disabled={imageGenerating} className="w-full sm:w-auto bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg text-sm font-bold disabled:opacity-50 transition shadow whitespace-nowrap">{imageGenerating ? 'Генерация...' : '🎨 Сгенерировать'}</button>
            </div>
            {lastGeneratedMediaId && editingPost.media?.find(m => m.id === lastGeneratedMediaId) && (
              <div className="mt-3 flex items-center gap-3 bg-white p-2 rounded-lg border shadow-sm">
                <img src={getMediaUrl(editingPost.media.find(m => m.id === lastGeneratedMediaId).key)} className="w-12 h-12 object-cover rounded-md" />
                <span className="text-xs text-gray-600 flex-grow">Сгенерировано</span>
                <button onClick={() => handleGenerateImage(imagePrompt, lastGeneratedMediaId)} disabled={imageGenerating} className="text-xs bg-amber-500 hover:bg-amber-600 text-white px-3 py-1.5 rounded-md disabled:opacity-50 font-bold transition shadow-sm">🔄 Заменить</button>
              </div>
            )}
          </div>

          <div className="bg-blue-50 p-4 rounded-xl border border-blue-100">
            <label className="block text-sm font-bold text-blue-800 mb-2">🔗 Кнопки под постом</label>
            {postButtons.map((btn, idx) => (
              <div key={idx} className="flex gap-2 mb-2">
                <input placeholder="Текст кнопки" className="p-2 border rounded-lg text-sm w-1/3 outline-none focus:ring-2 focus:ring-blue-500" value={btn.text} onChange={e => { const nb = [...postButtons]; nb[idx].text = e.target.value; setPostButtons(nb); }} />
                <input placeholder="https://ссылка" className="p-2 border rounded-lg text-sm flex-grow outline-none focus:ring-2 focus:ring-blue-500" value={btn.url} onChange={e => { const nb = [...postButtons]; nb[idx].url = e.target.value; setPostButtons(nb); }} />
                <button onClick={() => setPostButtons(postButtons.filter((_, i) => i !== idx))} className="text-red-500 font-bold px-2 hover:bg-red-50 rounded-lg transition">&times;</button>
              </div>
            ))}
            <button onClick={() => setPostButtons([...postButtons, { text: "", url: "" }])} className="text-sm bg-blue-100 hover:bg-blue-200 text-blue-700 px-4 py-1.5 rounded-lg font-bold mt-1 transition">+ Добавить кнопку</button>
          </div>

          <div className="bg-gray-50 p-4 rounded-xl border border-gray-200">
            <div className="flex justify-between items-center mb-3">
              <label className="block text-sm font-bold text-gray-700">🤖 Помощник ИИ</label>
              <button onClick={handleRunPipeline} disabled={runningPipeline} className="text-xs bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 rounded-lg font-bold disabled:opacity-50 transition shadow">🧠 Прогнать цепочку</button>
            </div>
            
            <div className="flex flex-col sm:flex-row gap-2 mb-3">
              <input placeholder="Задание для ИИ (например, 'Напиши пост про ...')" className="flex-grow p-2 border rounded-lg text-sm outline-none focus:ring-2 focus:ring-pink-500" value={aiPrompt} onChange={e => setAiPrompt(e.target.value)} />
              <button onClick={handleGenerateText} disabled={aiGenerating} className="w-full sm:w-auto bg-pink-600 hover:bg-pink-700 text-white px-4 py-2 rounded-lg text-sm font-bold disabled:opacity-50 transition shadow">{aiGenerating ? '...' : '✨ Написать с ИИ'}</button>
            </div>
            
            <div className="flex flex-wrap gap-2">
              <button onClick={handleTranslate} disabled={aiLoading} className="flex-grow sm:flex-grow-0 bg-indigo-500 hover:bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-bold disabled:opacity-50 transition shadow">🇷🇺 Перевести</button>
              <div className="flex items-center gap-1 bg-white border rounded-lg px-2 py-1 flex-grow sm:flex-grow-0 focus-within:ring-2 focus-within:ring-indigo-500">
                <input type="number" placeholder="Слов" className="w-16 outline-none text-sm bg-transparent" value={wordCount} onChange={e => setWordCount(e.target.value)} />
                <button onClick={handleRewrite} disabled={aiLoading} className="bg-indigo-500 hover:bg-indigo-600 text-white px-3 py-1 rounded-md text-sm font-bold disabled:opacity-50 transition">🔄 Рерайт</button>
              </div>
              <button onClick={handleClearLinks} disabled={linkClearing} className="bg-gray-600 hover:bg-gray-700 text-white px-4 py-2 rounded-lg text-sm font-bold disabled:opacity-50 transition shadow">{linkClearing ? '...' : '🧹 Очистить ссылки'}</button>
              {aiLoading && <span className="text-sm text-indigo-600 animate-pulse flex items-center ml-auto">Нейросеть думает...</span>}
            </div>
          </div>

          <div>
            <label className="block text-sm font-bold text-gray-700 mb-1">Текст поста</label>
            <RichTextEditor value={editText} onChange={setEditText} />
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
            <button onClick={closeEditor} className="px-6 py-2 text-gray-600 font-medium hover:bg-gray-100 rounded-lg transition">Отмена</button>
            <button onClick={saveEdit} className="px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold shadow transition">Сохранить</button>
          </div>
        </div>
      </Modal>

      {/* МОДАЛКА НАСТРОЙКИ ЦЕПОЧКИ */}
      <Modal isOpen={!!pipelineSource} onClose={() => setPipelineSource(null)} title={`Цепочка: ${pipelineSource?.title}`}>
        <div className="flex flex-col gap-4">
          <p className="text-sm text-gray-500 bg-gray-50 p-3 rounded-lg border">Шаги выполняются по порядку. «Условие» ищет фрагменты в текущем тексте и выбирает ветку «Если совпало» или «Иначе» — внутри веток можно добавлять шаги и новые условия (ELSE IF). Шаг «🚫 Не публиковать» внутри ветки остановит авто-публикацию при выполнении условия.</p>

          <StepEditor steps={pipelineSteps} onChange={setPipelineSteps} templates={templates} />

          <div className="flex justify-end gap-3 pt-4 border-t border-gray-100 mt-2">
            <button onClick={() => setPipelineSource(null)} className="px-6 py-2 text-gray-600 font-medium hover:bg-gray-100 rounded-lg transition">Отмена</button>
            <button onClick={savePipeline} disabled={savingPipeline} className="px-6 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg font-bold shadow transition disabled:opacity-50">{savingPipeline ? 'Сохранение...' : 'Сохранить цепочку'}</button>
          </div>
        </div>
      </Modal>

      {/* РЕКЛАМА: РЕДАКТОР И СТАТИСТИКА */}
      <Modal isOpen={!!adForm} onClose={() => setAdForm(null)} title={adForm?.id ? 'Редактирование баннера' : 'Новый баннер'} maxWidth="max-w-3xl">
        {adForm && (
          <form onSubmit={handleSaveAd} className="flex flex-col gap-4">
            <div className="grid sm:grid-cols-2 gap-3">
              <label className="text-xs font-bold text-gray-600">Название (внутреннее)
                <input className="mt-1 w-full p-2.5 border rounded-lg outline-none focus:ring-2 focus:ring-amber-400" value={adForm.name} onChange={e => setAdForm({ ...adForm, name: e.target.value })} placeholder="Например: Апгрейд на Pro" />
              </label>
              <label className="text-xs font-bold text-gray-600">Заголовок баннера *
                <input required className="mt-1 w-full p-2.5 border rounded-lg outline-none focus:ring-2 focus:ring-amber-400" value={adForm.title} onChange={e => setAdForm({ ...adForm, title: e.target.value })} placeholder="Pro — 50 источников и картинки" />
              </label>
              <label className="text-xs font-bold text-gray-600 sm:col-span-2">Подзаголовок
                <input className="mt-1 w-full p-2.5 border rounded-lg outline-none focus:ring-2 focus:ring-amber-400" value={adForm.subtitle} onChange={e => setAdForm({ ...adForm, subtitle: e.target.value })} placeholder="$15/мес · без ограничений на медиа" />
              </label>
              <label className="text-xs font-bold text-gray-600 sm:col-span-2">Ссылка (куда ведёт клик) *
                <input required className="mt-1 w-full p-2.5 border rounded-lg outline-none focus:ring-2 focus:ring-amber-400" value={adForm.target_url} onChange={e => setAdForm({ ...adForm, target_url: e.target.value })} placeholder="https://t.me/osdal?text=..." />
              </label>
              <label className="text-xs font-bold text-gray-600">Текст кнопки
                <input className="mt-1 w-full p-2.5 border rounded-lg outline-none focus:ring-2 focus:ring-amber-400" value={adForm.cta_text} onChange={e => setAdForm({ ...adForm, cta_text: e.target.value })} />
              </label>
              <label className="text-xs font-bold text-gray-600">Картинка (URL)
                <input className="mt-1 w-full p-2.5 border rounded-lg outline-none focus:ring-2 focus:ring-amber-400" value={adForm.image_url || ''} onChange={e => setAdForm({ ...adForm, image_url: e.target.value })} placeholder="https://..." />
              </label>
            </div>

            <div className="flex flex-col sm:flex-row gap-2 items-center">
              <input type="file" accept="image/*" onChange={handleAdUpload} disabled={adUploading} className="block w-full text-xs text-gray-500 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-amber-50 file:text-amber-700 hover:file:bg-amber-100" />
              {adUploading && <span className="text-xs text-gray-500">Загрузка...</span>}
              <span className="text-[11px] text-gray-400">Рекомендуемый размер 1600×200</span>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <label className="text-xs font-bold text-gray-600">Цвет фона
                <input type="color" className="mt-1 block h-10 w-full border rounded-lg cursor-pointer" value={adForm.bg_color || '#1d4ed8'} onChange={e => setAdForm({ ...adForm, bg_color: e.target.value })} />
              </label>
              <label className="text-xs font-bold text-gray-600">Цвет текста
                <input type="color" className="mt-1 block h-10 w-full border rounded-lg cursor-pointer" value={adForm.text_color || '#ffffff'} onChange={e => setAdForm({ ...adForm, text_color: e.target.value })} />
              </label>
            </div>

            <div>
              <div className="text-xs font-bold text-gray-600 mb-2">Кому показывать</div>
              <div className="flex flex-wrap gap-4">
                {['free', 'starter', 'pro', 'business'].map(plan => (
                  <label key={plan} className="flex items-center gap-2 text-sm">
                    <input type="checkbox" className="w-4 h-4 accent-amber-500" checked={adForm.audience_plans.includes(plan)} onChange={e => {
                      const next = e.target.checked ? [...adForm.audience_plans, plan] : adForm.audience_plans.filter(p => p !== plan)
                      setAdForm({ ...adForm, audience_plans: next })
                    }} />
                    <span className="uppercase text-xs font-bold text-gray-700">{plan}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <label className="text-xs font-bold text-gray-600">Баллов за клик
                <input type="number" step="0.1" min="0" className="mt-1 w-full p-2.5 border rounded-lg" value={adForm.points_per_click} onChange={e => setAdForm({ ...adForm, points_per_click: e.target.value })} />
              </label>
              <label className="text-xs font-bold text-gray-600">CPC, $
                <input type="number" step="0.01" min="0" className="mt-1 w-full p-2.5 border rounded-lg" value={adForm.cpc_usd} onChange={e => setAdForm({ ...adForm, cpc_usd: e.target.value })} />
              </label>
              <label className="text-xs font-bold text-gray-600">Кликов/день
                <input type="number" min="1" className="mt-1 w-full p-2.5 border rounded-lg" value={adForm.max_clicks_per_day} onChange={e => setAdForm({ ...adForm, max_clicks_per_day: e.target.value })} />
              </label>
              <label className="text-xs font-bold text-gray-600">Всего кликов
                <input type="number" min="0" className="mt-1 w-full p-2.5 border rounded-lg" value={adForm.max_clicks_total} onChange={e => setAdForm({ ...adForm, max_clicks_total: e.target.value })} />
              </label>
            </div>
            <div className="text-[11px] text-gray-400 -mt-2">«Всего кликов» = 0 — без общего лимита.</div>

            <div className="grid sm:grid-cols-2 gap-3">
              <label className="text-xs font-bold text-gray-600">Начало (UTC)
                <input type="datetime-local" className="mt-1 w-full p-2.5 border rounded-lg" value={adForm.starts_at || ''} onChange={e => setAdForm({ ...adForm, starts_at: e.target.value })} />
              </label>
              <label className="text-xs font-bold text-gray-600">Конец (UTC)
                <input type="datetime-local" className="mt-1 w-full p-2.5 border rounded-lg" value={adForm.ends_at || ''} onChange={e => setAdForm({ ...adForm, ends_at: e.target.value })} />
              </label>
            </div>

            <label className="flex items-center gap-2 text-sm font-bold text-gray-700">
              <input type="checkbox" className="w-4 h-4 accent-amber-500" checked={!!adForm.is_active} onChange={e => setAdForm({ ...adForm, is_active: e.target.checked })} />
              Включён — показывать сразу
            </label>

            <div className="border rounded-lg p-3 bg-gray-50">
              <div className="text-xs font-bold text-gray-500 mb-2">Предпросмотр</div>
              <AdBanner campaign={adForm} preview />
            </div>

            <div className="flex gap-2 border-t pt-4">
              <button type="submit" disabled={adSaving} className="flex-grow bg-amber-500 hover:bg-amber-600 text-white py-2.5 rounded-lg font-bold disabled:opacity-50">{adSaving ? 'Сохранение...' : 'Сохранить'}</button>
              <button type="button" onClick={() => setAdForm(null)} className="px-5 py-2.5 bg-white border rounded-lg font-bold text-gray-700 hover:bg-gray-50">Отмена</button>
            </div>
          </form>
        )}
      </Modal>

      <Modal isOpen={!!adStats} onClose={() => setAdStats(null)} title={`Статистика: ${adStats?.campaign?.name || adStats?.campaign?.title || ''}`} maxWidth="max-w-3xl">
        {adStats && (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                ['Показы', adStats.totals?.impressions ?? 0],
                ['Клики', adStats.totals?.clicks ?? 0],
                ['Баллы', adStats.totals?.points ?? 0],
                ['Расход, $', adStats.totals?.cost_usd ?? 0],
              ].map(([label, value]) => (
                <div key={label} className="bg-gray-50 border rounded-lg p-3 text-center">
                  <div className="text-xl font-bold text-gray-800">{value}</div>
                  <div className="text-[11px] text-gray-500 uppercase font-bold">{label}</div>
                </div>
              ))}
            </div>
            <p className="text-xs text-gray-500">Уникальные показы и клики: один инстанс учитывается один раз в сутки на кампанию. Расход — справочно (CPC × клики); списание с баланса появится на этапе сети Business.</p>
            {adStatsLoading ? <div className="text-center py-6 text-gray-500">Загрузка...</div> : (
              <div className="border rounded-lg overflow-x-auto">
                <table className="w-full text-sm min-w-[420px]">
                  <thead><tr className="bg-gray-50"><th className="p-2 text-left">Дата</th><th className="p-2 text-center">Показы</th><th className="p-2 text-center">Клики</th><th className="p-2 text-center">Баллы</th><th className="p-2 text-center">Расход</th></tr></thead>
                  <tbody>
                    {(adStats.by_day || []).map(row => (
                      <tr key={row.date} className="border-t">
                        <td className="p-2">{row.date}</td>
                        <td className="p-2 text-center">{row.impressions}</td>
                        <td className="p-2 text-center">{row.clicks}</td>
                        <td className="p-2 text-center">{row.points}</td>
                        <td className="p-2 text-center">${row.cost_usd}</td>
                      </tr>
                    ))}
                    {(!adStats.by_day || adStats.by_day.length === 0) && <tr><td colSpan="5" className="p-6 text-center text-gray-500">Пока нет данных: баннер ещё не показывался или выключен.</td></tr>}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* ОСТАЛЬНЫЕ МОДАЛКИ */}
      <Modal isOpen={showLibSelector} onClose={() => setShowLibSelector(false)} title="Выбрать из библиотеки" maxWidth="max-w-4xl">
        {mediaFolders.length > 0 && (
          <div className="flex items-center gap-2 mb-4">
            <span className="text-xs font-bold text-gray-500">Папка:</span>
            <select value={libSelectFolder} onChange={e => setLibSelectFolder(e.target.value)} className="border rounded p-1.5 text-sm">
              <option value="">Все папки</option>
              {mediaFolders.map(f => <option key={f.id} value={f.id}>📁 {f.name}</option>)}
            </select>
          </div>
        )}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
          {libSelectorMedia.map(m => (
            <div key={m.id} onClick={() => handleAttachFromLib(m.id)} className="cursor-pointer border rounded-xl overflow-hidden hover:ring-4 hover:ring-blue-100 transition-all group relative flex flex-col h-48 bg-gray-100">
              <div className="relative h-32 overflow-hidden">
                {m.type === 'video' ? <video src={getMediaUrl(m.key)} className="w-full h-full object-cover" controls /> : <img src={getMediaUrl(m.key)} className="w-full h-full object-cover" />}
                <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 flex items-center justify-center transition z-0">
                  <span className="text-white opacity-0 group-hover:opacity-100 font-bold text-lg">+ Добавить</span>
                </div>
              </div>
              <div className="px-2 py-1 text-[10px] text-gray-600 truncate leading-none" title={m.name || m.key}>{m.name || m.key}</div>
            </div>
          ))}
          {libSelectorMedia.length === 0 && <div className="col-span-full text-center py-10 text-gray-500">{libSelectFolder ? 'В этой папке нет материалов' : 'Библиотека пуста'}</div>}
        </div>
      </Modal>

      <Modal isOpen={!!editingSource} onClose={() => setEditingSource(null)} title={`Шаблоны для ${editingSource?.title}`} maxWidth="max-w-lg">
        <p className="text-sm text-gray-500 mb-4 bg-gray-50 p-3 rounded-lg border">Эти шаблоны будут отправляться <b>отдельными сообщениями</b> после публикации.</p>
        <div className="flex flex-col gap-2 mb-4">
          {editingSource?.templates?.map(t => (
            <div key={t.id} className="flex justify-between items-center bg-white p-2 rounded-lg shadow-sm text-sm border">
              <span className="font-medium">📎 {t.name}</span>
              <button onClick={() => handleDetachSourceTemplate(t.id)} className="text-red-500 font-bold px-2 hover:bg-red-50 rounded transition">&times;</button>
            </div>
          ))}
        </div>
        <div className="flex gap-2 border-t pt-4">
          <select className="border rounded-lg p-2 text-sm flex-grow outline-none focus:ring-2 focus:ring-blue-500" value={sourceTemplateId} onChange={e => setSourceTemplateId(e.target.value)}><option value="">-- Выбрать шаблон --</option>{templates.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
          <button onClick={handleAttachSourceTemplate} className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-bold shadow transition">Прикрепить</button>
        </div>
      </Modal>

      <Modal isOpen={!!editingTemplate && !!editTemplateData} onClose={closeEditTemplate} title={`Редактирование: ${editingTemplate?.name}`} maxWidth="max-w-2xl">
        <form id="editTemplateForm" onSubmit={handleUpdateTemplate} className="flex flex-col gap-4">
          <input placeholder="Название" className="p-2.5 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500" value={editTemplateData?.name || ''} onChange={e => setEditTemplateData({...editTemplateData, name: e.target.value})} required />
          <div>
            <label className="block text-sm font-bold text-gray-700 mb-1">Текст шаблона</label>
            <RichTextEditor value={editTemplateData?.text || ''} onChange={text => setEditTemplateData(prev => ({ ...prev, text }))} />
          </div>
          <div className="flex gap-4">
            <select className="p-2.5 border rounded-lg flex-1 outline-none focus:ring-2 focus:ring-blue-500" value={editTemplateData?.attach_mode || 'append'} onChange={e => setEditTemplateData({...editTemplateData, attach_mode: e.target.value})}><option value="append">В конец</option><option value="prepend">В начало</option></select>
            <select className="p-2.5 border rounded-lg flex-1 outline-none focus:ring-2 focus:ring-blue-500" value={editTemplateData?.folder_id || ''} onChange={e => setEditTemplateData({...editTemplateData, folder_id: e.target.value})}><option value="">-- Без папки --</option>{folders.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}</select>
          </div>
          
          <div className="border-t pt-4 mt-2">
            <label className="block text-sm font-bold text-gray-700 mb-2">Медиа шаблона</label>
            <div className="flex flex-wrap gap-2 mb-2">
              {editTemplateData?.media_json?.map((m, i) => (
                <div key={i} className="relative w-16 h-16 border rounded-lg group bg-gray-100 overflow-hidden">
                  {m.type === 'video' ? <video src={getMediaUrl(m.key)} className="w-full h-full object-cover" /> : <img src={getMediaUrl(m.key)} className="w-full h-full object-cover" />}
                  <button type="button" onClick={() => removeEditTemplateMedia(i)} className="absolute top-1 right-1 bg-red-500 text-white w-5 h-5 flex items-center justify-center text-[10px] rounded shadow">✕</button>
                </div>
              ))}
            </div>
            <input type="file" onChange={handleUploadEditTemplateMedia} disabled={editTplUploading} className="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100" />
            <button type="button" onClick={() => { setLibTargetType('template'); setShowLibSelector(true); }} className="text-xs bg-purple-100 hover:bg-purple-200 text-purple-700 px-3 py-1.5 rounded-lg font-bold transition mt-1">📁 Из библиотеки</button>
          </div>

          <div className="border-t pt-4 mt-2">
            <label className="block text-sm font-bold text-gray-700 mb-2">🔗 Кнопки шаблона</label>
            {editTemplateData?.buttons_json?.map((btn, idx) => (
              <div key={idx} className="flex gap-2 mb-2">
                <input placeholder="Текст" className="p-2 border rounded-lg text-sm w-1/3 outline-none focus:ring-2 focus:ring-blue-500" value={btn.text} onChange={e => updateEditTemplateButton(idx, 'text', e.target.value)} />
                <input placeholder="https://..." className="p-2 border rounded-lg text-sm flex-grow outline-none focus:ring-2 focus:ring-blue-500" value={btn.url} onChange={e => updateEditTemplateButton(idx, 'url', e.target.value)} />
                <button type="button" onClick={() => removeEditTemplateButton(idx)} className="text-red-500 font-bold px-2 hover:bg-red-50 rounded-lg transition">&times;</button>
              </div>
            ))}
            <button type="button" onClick={addEditTemplateButton} className="text-sm bg-gray-100 hover:bg-gray-200 text-gray-700 px-4 py-1.5 rounded-lg font-bold transition mt-2">+ Кнопка</button>
          </div>
        </form>
        <div className="flex justify-end gap-3 pt-4 border-t border-gray-100 mt-4">
          <button onClick={closeEditTemplate} className="px-6 py-2 text-gray-600 font-medium hover:bg-gray-100 rounded-lg transition">Отмена</button>
          <button type="submit" form="editTemplateForm" className="px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold shadow transition">Сохранить изменения</button>
        </div>
      </Modal>

      {/* КРАСИВАЯ МОДАЛКА АПГРЕЙДА */}
      <Modal isOpen={showUpgradeModal} onClose={() => setShowUpgradeModal(false)} title="Доступно на платных тарифах" maxWidth="max-w-md">
        <div className="text-center py-6">
          <div className="w-20 h-20 bg-gradient-to-br from-purple-100 to-indigo-100 rounded-full flex items-center justify-center mx-auto mb-4 shadow-inner">
            <span className="text-4xl">🚀</span>
          </div>
          <h3 className="text-xl font-bold text-gray-900 mb-2">Функция «{upgradeFeature}»</h3>
          <p className="text-gray-500 mb-6 text-sm leading-relaxed">
            Эта возможность доступна только на тарифах <b>Pro</b> и <b>Business</b>. 
            Перейдите на платный тариф, чтобы снять все ограничения и использовать нейросети на полную мощность.
          </p>
          <div className="flex flex-col gap-2">
            <a href="https://t.me/osdal" target="_blank" rel="noreferrer" className="w-full bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white font-bold py-3 rounded-xl shadow-lg transition transform hover:-translate-y-0.5">
              Связаться для покупки
            </a>
            <button onClick={() => setShowUpgradeModal(false)} className="w-full bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold py-3 rounded-xl transition">
              Позже
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}

export default App