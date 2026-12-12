# Сводит найденные исследователями кейсы (../cases/*.json) в data/market.json
import json, glob, re, sys, os
here = os.path.dirname(os.path.abspath(__file__)) + '/../'
SRC = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/work/cases/'
MAP = {'agro':'agro', 'hospitality':'tourism', 'trade':'trade', 'manufacturing':'industry', 'medicine':'medicine', 'construction':'construction', 'logistics':'logistics', 'services':'it'}
SOL = {'requests-assistant','orders-to-1c','docs-recognition','receivables','call-analytics','knowledge-assistant','product-cards','demand-forecast','quality-vision','equipment-monitoring','field-monitoring','other'}
clean = lambda s: re.sub(r'\s+', ' ', str(s or '').replace('«', '').replace('»', '').replace('—', ':').replace('–', '-')).strip()
out, bad = [], []
for p in sorted(glob.glob(SRC + '*.json')):
    for i, c in enumerate(json.load(open(p, encoding='utf-8')), 1):
        sec = MAP.get(c.get('sector'))
        url = clean(c.get('source_url'))
        if not sec or not url.startswith('http') or not clean(c.get('company')) or not clean(c.get('what')):
            bad.append((p, c.get('company'))); continue
        m = c.get('metric') or None
        if m and not clean(m.get('value')): m = None
        out.append({'id': f'{sec}-{i}', 'sector': sec, 'company': clean(c['company']), 'place': clean(c.get('place')), 'task': clean(c.get('task')), 'what': clean(c['what']),
            'result': clean(c.get('result')), 'metric': {'value': clean(m['value']), 'label': clean(m.get('label'))} if m else None, 'year': c.get('year') or None,
            'tech': [clean(t) for t in (c.get('tech') or [])][:3], 'implementer': clean(c.get('implementer')), 'source_name': clean(c.get('source_name')), 'source_title': clean(c.get('source_title')),
            'source_url': url, 'solution': c.get('solution') if c.get('solution') in SOL else 'other', 'note': clean(c.get('note'))})
json.dump(out, open(here + 'data/market.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
from collections import Counter
print(len(out), dict(Counter(c['sector'] for c in out)), 'отброшено', bad)
