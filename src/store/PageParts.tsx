/** The parts of the store page that come from the saved settings. */
import { link, list, obj, POLICIES, text, type Announcement, type Json } from '../core/page';

export function Announcements({ items }: { items: Announcement[] }) {
  return (
    <>
      {items.map((a) => (
        <p className="announce" key={a.text}>
          {a.text} {a.link && <a href={a.link} target="_blank" rel="noopener noreferrer">{a.linkText}</a>}
        </p>
      ))}
    </>
  );
}

/** A banner or text block placed between product sections. */
export function StoreBlock({ section }: { section: Json }) {
  if (section.type === 'text') {
    return (
      <section className="card">
        <h2>{text(section.title)}</h2>
        <p className="description">{text(section.body)}</p>
      </section>
    );
  }
  const picture = link(section.imageUrl);
  const href = link(section.buttonUrl);
  return (
    <section className="shop-hero block" style={picture ? { backgroundImage: `linear-gradient(90deg, rgba(0,0,0,.7), rgba(0,0,0,.25)), url("${picture.replace(/["\\]/g, encodeURIComponent)}")` } : undefined}>
      <h2>{text(section.headline, text(section.title))}</h2>
      <p>{text(section.subheadline)}</p>
      {href && text(section.buttonLabel) && <a className="hero-button" href={href} target="_blank" rel="noopener noreferrer">{text(section.buttonLabel)}</a>}
    </section>
  );
}

export function LegalFooter({ config }: { config: Json }) {
  const legal = obj(config.legal);
  const policies = obj(legal.policies);
  const details = [text(legal.name), text(legal.address), text(legal.hours), text(legal.phone), text(legal.email), text(legal.dti) && `DTI ${text(legal.dti)}`].filter(Boolean);
  const links = ([['messenger', 'Messenger'], ['facebook', 'Facebook'], ['instagram', 'Instagram'], ['dtiCertUrl', 'Business certificate'], ['birBadgeUrl', 'BIR registration']] as const)
    .map(([key, label]) => [link(legal[key]), label] as const)
    .filter(([href]) => href);
  const written = POLICIES.filter(([key]) => text(policies[key]));
  if (!details.length && !links.length && !written.length && !list(legal.items).length) return null;
  return (
    <div className="legal">
      {details.map((d) => <p key={d}>{d}</p>)}
      {links.length > 0 && <p className="row">{links.map(([href, label]) => <a key={label} href={href} target="_blank" rel="noopener noreferrer">{label}</a>)}</p>}
      {written.map(([key, label]) => (
        <details key={key}>
          <summary>{label}</summary>
          <p className="description">{text(policies[key])}</p>
        </details>
      ))}
    </div>
  );
}
