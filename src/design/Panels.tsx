import shop from '@shop';
import { presetOf, STORE_PRESETS } from '../core/presets';
import { color, DEFAULT_STORE_SECTIONS, LANDING_TYPES, list, obj, POLICIES, setIn, STORE_TYPES, TEMPLATES, type Field, type Json } from '../core/page';
import { fillLanding } from '../core/starter';
import type { Product } from '../core/store';
import { FieldEditor, Sections } from './Fields';

interface Props {
  config: Json;
  categories: string[];
  products: Product[];
  onChange: (config: Json) => void;
}

const value = (config: Json, path: string[]): unknown => path.reduce<unknown>((at, key) => obj(at)[key], config);
const field = (key: string, label: string, kind: Field['kind'] = 'text', max?: number, extra: Partial<Field> = {}): Field => ({ key, label, kind, max, ...extra });

/** Editors for a group of values stored under one path. */
function Group({ title, path, fields, config, categories, onChange, open = false }: Omit<Props, 'products'> & { title: string; path: string[]; fields: Field[]; open?: boolean }) {
  return (
    <details className="card" open={open}>
      <summary>{title}</summary>
      <div className="stack">
        {fields.map((f) => (
          <FieldEditor key={f.key} field={f} value={value(config, [...path, f.key])} categories={categories} onChange={(v) => onChange(setIn(config, [...path, f.key], v))} />
        ))}
      </div>
    </details>
  );
}

export function LandingPanel(props: Props) {
  const { config, categories, products, onChange } = props;
  const landing = obj(config.landing);
  const theme = obj(landing.theme);
  return (
    <div className="stack">
      <div className="card">
        <label className="check">
          <input type="checkbox" checked={landing.enabled === true} onChange={(e) => onChange(setIn(config, ['landing', 'enabled'], e.target.checked))} />
          Show the landing page to visitors
        </label>
        <p className="muted">When off, visitors go straight to the shop.</p>
        <button
          type="button"
          onClick={() =>
            (!list(landing.sections).length || window.confirm('Replace the sections below with a fresh page made from your shop details? Nothing is published until you press Publish.')) &&
            onChange(fillLanding(config, shop, `l${Date.now().toString(36)}`))
          }
        >
          Fill with my shop info
        </button>
        <p className="muted">Makes a starting page using your shop name and the business details from the Store page tab.</p>
      </div>
      <details className="card" open>
        <summary>Sections</summary>
        <Sections types={LANDING_TYPES} sections={list(landing.sections)} categories={categories} products={products} onChange={(s) => onChange(setIn(config, ['landing', 'sections'], s))} />
      </details>
      <details className="card">
        <summary>Colors and style</summary>
        <div className="stack">
          <label>
            Style
            <select
              value={TEMPLATES[String(landing.template)] ? String(landing.template) : ''}
              onChange={(e) => {
                const chosen = TEMPLATES[e.target.value];
                if (chosen) onChange(setIn(setIn(config, ['landing', 'template'], e.target.value), ['landing', 'theme'], chosen.theme));
              }}
            >
              <option value="">My own colors</option>
              {Object.entries(TEMPLATES).map(([key, t]) => <option key={key} value={key}>{t.label}</option>)}
            </select>
          </label>
          <div className="fields">
            {([['p', 'Main'], ['a', 'Accent'], ['bg', 'Background'], ['sf', 'Cards'], ['tx', 'Text']] as const).map(([key, label]) => (
              <label key={key}>{label}<input type="color" value={color(theme[key], '#ffffff')} onChange={(e) => onChange(setIn(config, ['landing', 'theme', key], e.target.value.toUpperCase()))} /></label>
            ))}
          </div>
          <label>
            Welcome banner layout
            <select value={theme.hero === 'center' ? 'center' : 'split'} onChange={(e) => onChange(setIn(config, ['landing', 'theme', 'hero'], e.target.value))}>
              <option value="split">Text beside picture</option>
              <option value="center">Centered</option>
            </select>
          </label>
        </div>
      </details>
      <Group {...props} title="Shop name and logo" path={['landing', 'brand']} fields={[field('name', 'Name', 'text', 60), field('logo', 'Logo (leave empty for the shop logo)', 'image')]} />
      <Group {...props} title="Contact details" path={['landing', 'contact']} fields={[field('phone', 'Phone', 'text', 40), field('email', 'Email', 'text', 100), field('address', 'Address', 'text', 200), field('hours', 'Opening hours', 'long', 200), field('messenger', 'Messenger link', 'link', 600), field('facebook', 'Facebook link', 'link', 600), field('instagram', 'Instagram link', 'link', 600), field('tiktok', 'TikTok link', 'link', 600), field('mapUrl', 'Directions link', 'link', 600), field('mapQuery', 'Map search (address or place name)', 'text', 200)]} />
      <Group {...props} title="Floating button" path={['landing', 'mainBtn']} fields={[field('mode', 'It opens', 'choice', undefined, { choices: [['shop', 'The shop'], ['messenger', 'Messenger'], ['off', 'No button']] }), field('text', 'Button text', 'text', 24)]} />
      <Group {...props} title="Search engines" path={['landing', 'seo']} fields={[field('title', 'Page title', 'text', 70), field('description', 'Description', 'long', 170)]} />
    </div>
  );
}

export function StorePanel(props: Props) {
  const { config, categories, products, onChange } = props;
  const saved = list(config.sections);
  return (
    <div className="stack">
      <details className="card">
        <summary>Store colors</summary>
        <label>
          Color set
          <select value={presetOf(config)} onChange={(e) => onChange(setIn(config, ['shop', 'theme', 'preset'], e.target.value))}>
            {Object.entries(STORE_PRESETS).map(([key, p]) => <option key={key} value={key}>{p.label}</option>)}
          </select>
        </label>
        <p className="muted">Only the online store changes color.</p>
      </details>
      <Group {...props} open title="Top banner" path={['banner']} fields={[field('title', 'Heading', 'text', 80), field('subtitle', 'Line under it', 'text', 200)]} />
      <details className="card" open>
        <summary>Sections</summary>
        <Sections types={STORE_TYPES} sections={saved.length ? saved : DEFAULT_STORE_SECTIONS} categories={categories} products={products} onChange={(s) => onChange({ ...config, sections: s })} />
      </details>
      <Group {...props} title="Announcement strip" path={['announce']} fields={[field('text', 'Message (empty for none)', 'text', 160), field('linkText', 'Link text', 'text', 30), field('link', 'Link', 'link', 300), field('start', 'Starts (optional)', 'datetime'), field('end', 'Ends (optional)', 'datetime')]} />
      <details className="card">
        <summary>Product list</summary>
        <div className="stack">
          <label className="check">
            <input type="checkbox" checked={obj(config.catalog).hideSoldOut !== false} onChange={(e) => onChange(setIn(config, ['catalog', 'hideSoldOut'], e.target.checked))} />
            Hide sold-out items at first
          </label>
          {([['showPriceFilter', 'Let shoppers filter by price'], ['showRecentlyViewed', 'Show recently viewed products']] as const).map(([key, label]) => (
            <label className="check" key={key}>
              <input type="checkbox" checked={obj(config.catalog)[key] !== false} onChange={(e) => onChange(setIn(config, ['catalog', key], e.target.checked))} />
              {label}
            </label>
          ))}
          <FieldEditor field={field('pageSize', 'Products per page (8 to 96)', 'number', 96, { min: 8 })} value={obj(config.catalog).pageSize} categories={categories} onChange={(v) => onChange(setIn(config, ['catalog', 'pageSize'], v))} />
        </div>
      </details>
      <Group {...props} title="Business details in the footer" path={['legal']} fields={[field('name', 'Business name', 'text', 120), field('address', 'Address', 'text', 200), field('hours', 'Opening hours', 'text', 200), field('phone', 'Phone', 'text', 40), field('email', 'Email', 'text', 100), field('dti', 'DTI number', 'text', 60), field('messenger', 'Messenger link', 'link', 600), field('facebook', 'Facebook link', 'link', 600), field('instagram', 'Instagram link', 'link', 600), field('dtiCertUrl', 'Business certificate picture (DTI), shown as a link', 'image'), field('birBadgeUrl', 'BIR registration seal picture, shown as a link', 'image')]} />
      <Group {...props} title="Shop policies" path={['legal', 'policies']} fields={POLICIES.map(([key, label]) => field(key, label, 'long', 4000))} />
    </div>
  );
}
