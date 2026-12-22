"""Validate the static Firebase release, including public URLs and preview assets."""
import json
import hashlib
import re
import xml.etree.ElementTree as ET
from html import unescape
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit

root = Path(__file__).resolve().parent / 'public'
studio = root / 'mailstudio'
concepts = root / 'website-concepten'
origin = 'https://jimdesigns.nl'
route = '/emailmarketing'
aliases = {'/emailmarketing-uitbesteden.html', '/emailmarketing.html', '/emailmarketing/'}
hosting = json.loads((root.parent / 'firebase.json').read_text())['hosting']
rewrite = {'source': route, 'destination': '/emailmarketing.html'}
assert hosting['rewrites'][0] == rewrite, hosting['rewrites']
for source in aliases:
    rules = [r for r in hosting['redirects'] if r.get('source') == source]
    assert rules == [dict(source=source, destination=route, type=301)], (source, rules)
assert not any(r.get('source') == route for r in hosting['redirects'])
assert any(h['key'].lower() == 'x-robots-tag' and 'noindex' in h['value'].lower()
           for group in hosting['headers'] if group['source'] == '/mailstudio/**/*.html'
           for h in group['headers']), 'Missing noindex header for mailstudio previews'

sitemap = [loc.text for loc in ET.parse(root / 'sitemap.xml').iterfind('.//{*}loc')]
private_path = re.compile(r'^/(?:login|notas)(?:/|$)')
for path in ('/', route, '/logodesign', '/grafisch-ontwerp.html',
             '/website-laten-maken.html', '/webshop-laten-maken.html'):
    assert sitemap.count(origin + path) == 1, (path, sitemap)
for url in sitemap:
    path = urlsplit(url).path
    assert path not in aliases and not path.startswith('/mailstudio/'), url
    assert not private_path.match(path), url

# Both entry points serve the same app, with the same private-page policy.
assert not (root / 'login').exists(), 'Static content would shadow the login rewrite'
assert [r for r in hosting['rewrites'] if r.get('source') == '/login'] == [
    {'source': '/login', 'destination': '/notas/index.html'}]
assert [r for r in hosting['redirects'] if r.get('source') in ('/login', '/login/')] == [
    {'source': '/login/', 'destination': '/login', 'type': 301}]
private_headers = {h['key'].lower(): h['value'] for group in hosting['headers']
                   if group['source'] == '/{login,login/,notas/**}' for h in group['headers']}
assert private_headers.get('cache-control') == 'no-store'
assert private_headers.get('x-robots-tag') == 'noindex, nofollow, noarchive'
assert private_headers.get('referrer-policy') == 'no-referrer'
assert private_headers.get('x-frame-options') == 'DENY'
policy = private_headers['content-security-policy']
assert "frame-ancestors 'none'" in policy and "form-action 'self'" in policy


class Scan(HTMLParser):
    def __init__(self, path):
        self.path = path
        super().__init__()
        self.ids, self.refs, self.canonicals, self.h1 = [], [], [], []
        self.meta, self.schema = {}, []
        self.in_heading = self.in_schema = False
        self.text = path.read_text()
        self.feed(self.text)
        self.close()
        assert len(self.ids) == len(set(self.ids)), f'Duplicate IDs in {path}'

    def handle_starttag(self, tag, attrs):
        d = dict(attrs)
        if 'id' in d:
            self.ids.append(d['id'])
        if tag == 'h1':
            self.h1.append('')
            self.in_heading = True
        if tag == 'script' and d.get('type') == 'application/ld+json':
            self.in_schema = True
        if tag == 'link' and d.get('rel') == 'canonical':
            self.canonicals.append(d['href'])
        if tag == 'meta':
            self.meta[d.get('property') or d.get('name')] = d.get('content', '')
        self.refs.extend(d[k] for k in ('src', 'href', 'poster', 'data-src', 'data-full') if d.get(k))
        if d.get('srcset'):
            self.refs.extend(item.split()[0] for item in d['srcset'].split(',') if item.strip())

    def handle_data(self, data):
        if self.in_heading:
            self.h1[-1] += data
        if self.in_schema:
            self.schema.append(data)

    def handle_endtag(self, tag):
        if tag == 'h1':
            self.in_heading = False
        if tag == 'script':
            self.in_schema = False


demo_mails = {*root.joinpath('template-studio').rglob('emails/*.html'), *root.joinpath('emails').rglob('*.html')}
files = [*root.glob('*.html'), *concepts.rglob('*.html'), *studio.rglob('*.html'), *demo_mails]
pages = {file: Scan(file) for file in files}
home = pages[root / 'index.html']
service = pages[root / 'emailmarketing.html']
logo_page = pages[root / 'logodesign.html']
# Every indexable route is listed once. Test the HTML Google can read without JS.
public_routes = {
    '/': 'index', '/prijzen': 'prijzen', '/over-jim': 'over-jim',
    '/website-laten-maken.html': 'website-laten-maken',
    '/webshop-laten-maken.html': 'webshop-laten-maken',
    '/logodesign': 'logodesign', '/grafisch-ontwerp.html': 'grafisch-ontwerp',
    route: 'emailmarketing', '/portfolio.html': 'portfolio', '/templates.html': 'templates'
}
assert sorted(sitemap) == sorted(origin + path for path in public_routes)
assert [n.text for n in ET.parse(root / 'sitemap_index.xml').iterfind('.//{*}loc')] == [origin + '/sitemap.xml']
for path in ('/prijzen', '/over-jim'):
    assert {'source': path, 'destination': path + '.html'} in hosting['rewrites']
    for ending in ('/', '.html'):
        assert {'source': path + ending, 'destination': path, 'type': 301} in hosting['redirects']

flow_demos = list((root / 'template-studio/flow-kit').rglob('*.html'))
assert flow_demos
for path in flow_demos:
    assert 'noindex' in Scan(path).meta.get('robots', '').lower(), path

expected_prices = {
    'website-laten-maken': [450, 600, 750], 'webshop-laten-maken': [1200],
    'logodesign': [125], 'grafisch-ontwerp': [595, 125, 75, 295, 45, 150],
    'emailmarketing': []
}
titles, descriptions, share_cards = set(), set(), set()
services = {}
org_id = origin + '/#organization'
for path, name in public_routes.items():
    page, url = pages[root / f'{name}.html'], origin + path
    assert page.canonicals == [url] and page.meta['og:url'] == url, url
    assert not {'noindex', 'nosnippet'}.intersection(re.split(r'[, ]+', page.meta['robots'].lower())), url
    assert len(page.h1) == 1 and page.h1[0].strip(), url
    assert '/prijzen' in page.refs and '/over-jim' in page.refs, url
    title, = re.findall(r'<title>(.*?)</title>', page.text)
    title = unescape(title)
    desc = page.meta['description']
    assert title and title not in titles and title == page.meta['og:title'] == page.meta['twitter:title'], url
    assert desc and desc not in descriptions and desc == page.meta['og:description'] == page.meta['twitter:description'], url
    titles.add(title)
    descriptions.add(desc)
    image = page.meta['og:image']
    assert image.startswith(origin + '/') and image == page.meta['twitter:image'], name
    assert image not in share_cards, f'Shared preview was reused on {name}'
    share_cards.add(image)
    page.refs.append(image)
    graph = json.loads(''.join(page.schema))['@graph']
    nodes = {node['@id']: node for node in graph}
    assert len(nodes) == len(graph), url
    org = nodes[org_id]
    assert org['@type'] == 'Organization' and org['name'] == 'JimDesigns' and org['url'] == origin + '/'
    assert org['email'] == 'info@jimdesigns.nl' and org['logo'] == origin + '/assets/jimdesigns-logo.svg'
    assert nodes[origin + '/#website']['publisher']['@id'] == org_id
    info = nodes[url + '#webpage']
    assert info['url'] == url and info['name'] == title and info['description'] == desc, url
    assert info['publisher']['@id'] == org_id and info['isPartOf']['@id'] == origin + '/#website', url
    if path != '/':
        assert nodes[info['breadcrumb']['@id']]['itemListElement'][-1]['item'] == url
    if name in expected_prices:
        assert info['mainEntity']['@id'] == url + '#service'
        svc = nodes[url + '#service']
        assert svc['@type'] == 'Service' and svc['provider']['@id'] == org_id and svc['url'] == url
        amounts = [offer['priceSpecification'] for offer in svc.get('offers', [])]
        assert [spec['minPrice'] for spec in amounts] == expected_prices[name], url
        assert all(spec['priceCurrency'] == 'EUR' and 'price' not in spec for spec in amounts)
        services[svc['@id']] = svc
    if name == 'prijzen':
        catalogue = nodes
        assert nodes[info['mainEntity']['@id']]['@type'] == 'OfferCatalog'
    # Inspect rendered copy separately from the LD+JSON numbers and head metadata.
    body = ' '.join(re.sub('<[^>]+>', ' ', page.text.split('<main', 1)[1].split('</main>')[0]).split())
    assert '€1.250' not in body, url
    if name in ('emailmarketing', 'prijzen'):
        for fact in ('19%', 'minimum van €250 per maand', '€1.000', '€250', '€2.000', '€380',
                     'Starter', '€300 per maand', 'Growth', '€450', 'Scale', '€750', 'Premium', '€1.200 per maand'):
            assert fact in body.replace('19 %', '19%'), (name, fact)
    if name == 'prijzen':
        for fact in ('Website met één pagina Vanaf €450', 'Website met meerdere pagina’s Vanaf €600',
                     'Premium website op maat Vanaf €750', 'Shopify-webshop Vanaf €1.200',
                     'Logo laten ontwerpen Vanaf €125', 'Poster of flyer Vanaf €125',
                     'Visitekaartje Vanaf €45'):
            assert fact in body, fact
for key, svc in services.items():
    assert catalogue[key] == svc, f'Price list differs from {key}'

assert 'emailmarketing' in re.sub(r'[\s-]', '', service.h1[0].lower()), service.h1
for page, anchors in (
    (home, 'main het-werk inbox grafisch-werk diensten over vragen contact motion-navigation '
           'project-mos project-noord project-korst project-coupe'),
    (service, 'navigation main inhoud onderdeel-1 onderdeel-2 onderdeel-3 onderdeel-4 onderdeel-5 vragen'),
):
    missing = set(anchors.split()).difference(page.ids)
    assert not missing, f'Missing legacy anchors: {missing}'

# Every JimDesigns landing page uses the same Firestore-backed contact flow.
contact_pages = [*root.glob('*.html'), concepts / 'index.html']
confirmation = root / 'bedankt.html'
contact_pages.remove(confirmation)


def version(path):
    return hashlib.sha256((root / path).read_bytes()).hexdigest()[:12]


loader = '/contact.js?v=firebase-' + version('contact.js')
assert '/firebase/contact.js?v=' + version('firebase/contact.js') in (root / 'contact.js').read_text()

# Relative bundle URLs would resolve to different paths under /login and /notas/.
login = Scan(root / 'notas/index.html')
assert 'noindex' in login.meta.get('robots', '') and 'login-form' in login.ids
for asset in ('notas/firebase.js', 'notas/firebase.css'):
    assert '/' + asset + '?v=' + version(asset) in login.refs, asset

# A deploy must contain both lazy modules and all their shared ESM dependencies.
entry = root / 'notas/firebase.js'
script = entry.read_text()
for module in ('mount', 'pdf'):
    assert re.search(r'import\("\./chunks/' + module + r'-[A-Z0-9]+\.js"\)', script), module
visited, pending = set(), [entry]
while pending:
    module = pending.pop()
    if module in visited:
        continue
    visited.add(module)
    for dependency in re.findall(r'"(\./(?:chunks/)?[\w-]+\.js)"', module.read_text()):
        chunk = module.parent / dependency
        assert chunk.is_file(), (module, chunk)
        pending.append(chunk)
assert set((root / 'notas/chunks').glob('*.js')) == visited - {entry}
assert 'synthetic-emulator-key' not in script and 'demo-jimdesigns' not in script

form_markup = re.search(r'<form [^>]*id="contact-form".*?</form>', home.text, re.S).group()
for file in contact_pages:
    page = pages[file]
    assert set(('contact', 'contact-form', 'contact-message', 'contact-name', 'contact-email',
                'contact-website', 'company-url')).issubset(page.ids), file
    assert page.refs.count('#contact') >= 1, file
    assert page.refs.count(loader) == 1 and page.text.count(form_markup) == 1, file
    assert not any('?project=' in ref for ref in page.refs), file
    assert '/studio/contact.css' in page.refs and '/studio/enquiry.js' in page.refs, file
    assert 'JimDesigns</a>' in page.text.split('</header>', 1)[0], file
thanks = pages[confirmation]
assert thanks.canonicals == [origin + '/bedankt'] and 'noindex' in thanks.meta['robots']
assert 'contact-form' not in thanks.ids and '/' in thanks.refs and thanks.h1 == ['Dankjewel!']
assert {'source': '/bedankt', 'destination': '/bedankt.html'} in hosting['rewrites']
assert not any('bedankt' in loc for loc in sitemap)
assert any(h['key'].lower() == 'x-robots-tag' and 'noindex' in h['value'].lower()
           for group in hosting['headers'] if group['source'] == '/bedankt' for h in group['headers'])
assert '/bedankt' in (root / 'firebase/contact.js').read_text()

website_rates = ['€450', '€600', '€750', '€1.200']
for filename in ('website-laten-maken.html', 'webshop-laten-maken.html'):
    page = pages[root / filename]
    assert 'pakketten' in page.ids
    assert re.findall(r'class="plan-price">Vanaf <strong>([^<]+)', page.text) == website_rates, filename
    assert all(old not in page.text for old in ('€1.250', '€2.000', '€3.000')), filename
assert '€295' not in home.text + logo_page.text
graphics = pages[root / 'grafisch-ontwerp.html']
assert 'Logoontwerp vanaf €125' in graphics.meta['description']
assert {'ontwerp-prijzen', 'drukproef'}.issubset(graphics.ids)
assert '/studio/drukwerk.js' in graphics.refs
assert 'href="#contact" data-plan=' in graphics.text.split('<dialog class="print-dialog"', 1)[1]
for slug, price, sides in [('plons', 125, 2), ('spant', 595, 2), ('sjees', 125, 1),
                           ('soda', 75, 2), ('faye', 45, 2), ('pici', 150, 2)]:
    piece = graphics.text.split(f'id="werk-{slug}"', 1)[1].split('</article>', 1)[0]
    assert piece.count('data-full=') == sides and f'data-open="{slug}"' in piece, slug
    assert f'vanaf €{price}<' in piece and 'href="#contact" data-plan=' in piece, slug
prices = {
    'index.html': ['€125', '€450', '€1.200'],
    'logodesign.html': ['€125'],
    'emailmarketing.html': ['19%', '€250'],
    'website-laten-maken.html': website_rates,
    'webshop-laten-maken.html': website_rates,
}
for name, amounts in prices.items():
    text = re.sub(r'<[^>]+>', '', pages[root / name].text)
    for price in amounts:
        assert price in text, (name, price)
for name in ('index.html', 'portfolio.html', 'website-laten-maken.html', 'webshop-laten-maken.html',
             'grafisch-ontwerp.html', 'templates.html', '404.html'):
    assert route in pages[root / name].refs, (name, route)
assert '/' in service.refs, 'Missing homepage link'
for link in ('/website-laten-maken.html', '/webshop-laten-maken.html', '/grafisch-ontwerp.html'):
    assert link in service.refs and link in home.refs, link

# The portfolio reader constructs these paths at runtime from two JSON literals.
catalog = (studio / 'portfolio.js').read_text()
designs, _ = json.JSONDecoder().raw_decode(catalog.split('const designs =', 1)[1].lstrip())
projects, _ = json.JSONDecoder().raw_decode(catalog.split('const projects =', 1)[1].lstrip())
assert len({design['url'] for design in designs.values()}) >= 9
for slug, design in designs.items():
    service.refs.extend([design['url'], f'/mailstudio/beeld/{slug}.jpg'])
reader = pages[root / 'templates.html']
assert any(urlsplit(url).path == '/mailstudio/portfolio.js' for url in reader.refs)
assert 'sandbox="allow-same-origin"' in reader.text
archive, _ = json.JSONDecoder().raw_decode((root / 'collection.js').read_text().split('window.COLLECTION =', 1)[1].lstrip())
for mail in archive:
    assert root / 'emails' / (mail['id'] + '.html') in demo_mails
    assert (root / 'previews' / (mail['id'] + '-cover.webp')).is_file()
project_slugs = {project[0] for project in projects}
for slug in project_slugs:
    service.refs.append(f'/mailstudio/sites/{slug}.html')
    service.refs.extend(f'/mailstudio/beeld/{slug}-{width}.jpg' for width in (390, 1440))
for slug in ('atelier-faye', 'luwte', 'korst', 'noord', 'mos', 'coupe'):
    assert slug in project_slugs, slug
    assert (concepts / slug / 'index.html').is_file()

web = pages[root / 'website-laten-maken.html']
for slug in project_slugs | {'slowday'}:
    detail = f'/mailstudio/sites/{slug}.html'
    for surface in (web, pages[concepts / 'index.html']):
        assert detail in surface.refs, (surface.path, detail)
    web.refs.extend([f'/mailstudio/beeld/{slug}-390.jpg', f'/mailstudio/beeld/{slug}-1440.jpg'])
assert 'noindex' in pages[root / '404.html'].meta.get('robots', '')
assert {'source': '/vnv', 'destination': '/404.html'} in hosting['rewrites']
assert any(rule.get('source') == '/webdesign' and rule['destination'] == '/website-laten-maken.html'
           and rule['type'] == 301 for rule in hosting['redirects'])

for path in studio.rglob('*.html'):
    assert 'noindex' in pages[path].meta.get('robots', '').lower(), path

assert {'source': '/logodesign', 'destination': '/logodesign.html'} in hosting['rewrites']
assert '/logodesign' in home.refs and '/logodesign' in pages[root / 'grafisch-ontwerp.html'].refs
for alias in ('/logodesign.html', '/logodesign/'):
    assert {'source': alias, 'destination': '/logodesign', 'type': 301} in hosting['redirects']
assert len(logo_page.h1) == 1 and 'logos' in logo_page.ids
for slug in ('sjees', 'snuit', 'spant'):
    for variant in ('', '-zwart', '-wit', '-teken', '-werk', '-sticker'):
        asset = f'/studio/logos/{slug}{variant}.svg'
        ET.parse(root / asset[1:])
        logo_page.refs.append(asset)

# Resolve root-relative URLs, deep links, and local CSS assets just as a browser would.
references = {path: page.refs for path, page in pages.items()}
fragment_targets = {path for path, page in pages.items() if path in contact_pages or path in demo_mails or studio in path.parents}
for folder in (concepts, studio, root / 'studio'):
    for path in folder.rglob('*.css'):
        references[path] = re.findall(r'url\(["\']?([^"\')]+)', path.read_text())
checks = 0
for path, refs in references.items():
    source = path.relative_to(root)
    base = origin + (route if path == root / 'emailmarketing.html' else '/' + source.as_posix())
    for ref in refs:
        url = urlsplit(urljoin(base, ref))
        if url.netloc != 'jimdesigns.nl':
            continue
        if path in contact_pages:
            assert not private_path.match(url.path), (source, ref, 'Private login linked from public page')
        assert url.path not in aliases, (source, ref, 'link directly to ' + route)
        resolved = next((route['destination'] for route in hosting['rewrites']
                         if route.get('source') == url.path), url.path)
        dest = root / unquote(resolved).lstrip('/')
        if dest.is_dir():
            dest /= 'index.html'
        assert dest.is_file(), (source, ref)
        if url.fragment and dest in fragment_targets:
            assert unquote(url.fragment) in pages[dest].ids, (source, ref)
        checks += 1

assert 'Eigen ontwerpconcepten' in pages[root / 'portfolio.html'].text
assert '/firebase/contact.js' in (root / 'contact.js').read_text()
for pattern in ('*.php', '*.sqlite*', '*.db'):
    assert not any(root.rglob(pattern)), pattern
print(f'Validated routing, private login, {len(public_routes)} SEO pages, {len(flow_demos)} noindex flow demos, previews, prices, seven concepts, {len(contact_pages)} contact forms, {len(demo_mails)} demo mails, Firebase runtime and {checks} local references.')
