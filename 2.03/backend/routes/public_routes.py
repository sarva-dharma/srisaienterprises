import json
import time
import urllib.request
import urllib.error
from collections import defaultdict, deque
from flask import Blueprint, request, jsonify
from backend.database import db
from backend.models import Service, Lead, BlogPost
from backend.services.jurisdiction_data import (
    BENGALURU_JURISDICTION_REGISTRY,
    evaluate_sanction_bylaws
)

public_bp = Blueprint('public_bp', __name__)

OLLAMA_URL = 'http://127.0.0.1:11434/api/chat'
OLLAMA_MODEL = 'qwen2.5:1.5b'
_RATE_WINDOW_SEC = 60
_RATE_MAX_REQ = 12
_ip_hits = defaultdict(deque)

@public_bp.route('/services', methods=['GET'])
def get_services():
    """Retrieve all active services ordered by display_order."""
    services = Service.query.filter_by(is_active=True).order_by(Service.display_order.asc()).all()
    return jsonify({
        'count': len(services),
        'services': [s.to_dict() for s in services]
    })


@public_bp.route('/services/<slug>', methods=['GET'])
def get_service_detail(slug):
    service = Service.query.filter_by(slug=slug, is_active=True).first()
    if not service:
        return jsonify({'error': 'Service not found'}), 404
    return jsonify({'service': service.to_dict()})


@public_bp.route('/jurisdictions', methods=['GET'])
def get_jurisdictions():
    """Retrieve list of registered Bengaluru localities and zones."""
    return jsonify({
        'localities': [
            {
                'id': item['id'],
                'name': item['name'],
                'zone': item['zone'],
                'primary_authority': item['primary_authority'],
                'nambike_nakshe_active': item['nambike_nakshe_active']
            }
            for item in BENGALURU_JURISDICTION_REGISTRY
        ]
    })


@public_bp.route('/jurisdictions/check', methods=['POST'])
def check_jurisdiction():
    """
    Evaluates plot parameters against GBA 2026, Nambike Nakshe,
    BBMP/BDA/BIAAPA/STRR bylaws, setbacks, FAR, and NOCs.
    """
    data = request.get_json() or {}
    locality_id = data.get('locality_id', 'whitefield')
    plot_width = float(data.get('plot_width', 30))
    plot_length = float(data.get('plot_length', 40))
    road_width = float(data.get('road_width', 30))
    building_type = data.get('building_type', 'Residential')

    result = evaluate_sanction_bylaws(
        locality_id=locality_id,
        plot_width=plot_width,
        plot_length=plot_length,
        road_width=road_width,
        building_type=building_type
    )

    return jsonify(result)


@public_bp.route('/calculator/estimate', methods=['POST'])
def calculate_estimate():
    """
    Computes estimated municipal scrutiny fees, betterment levy,
    AutoDCR drafting, and architect liaisoning charges.
    """
    data = request.get_json() or {}
    plot_width = float(data.get('plot_width', 30))
    plot_length = float(data.get('plot_length', 40))
    floors = int(data.get('floors', 3))  # e.g. G+2 = 3 floors
    has_b_khata = bool(data.get('has_b_khata', False))
    locality_id = data.get('locality_id', 'whitefield')

    plot_area_sqft = plot_width * plot_length
    builtup_area_sqft = plot_area_sqft * 0.75 * floors  # Approx coverage per floor

    # Lookup locality betterment rate
    loc = next((l for l in BENGALURU_JURISDICTION_REGISTRY if l['id'] == locality_id), None)
    betterment_rate = loc['typical_betterment_rate'] if loc else 250

    # Municipal Scrutiny fee (approx 3.5 INR per sq ft builtup + cess)
    scrutiny_fee = round(builtup_area_sqft * 3.5 + 2500, 2)
    
    # Ground water / RWH / Tree cess (statutory municipal levy)
    statutory_cess = round(builtup_area_sqft * 1.8, 2)

    # Betterment charges if B-Khata conversion is needed
    betterment_fee = round(plot_area_sqft * betterment_rate, 2) if has_b_khata else 0.0

    # AutoDCR / PreDCR drafting and Liaisoning fee
    cad_drafting_fee = round(max(18000.0, builtup_area_sqft * 8.5), 2)
    liaisoning_fee = round(max(25000.0, builtup_area_sqft * 10.0), 2)

    total_estimated = scrutiny_fee + statutory_cess + betterment_fee + cad_drafting_fee + liaisoning_fee

    return jsonify({
        'plot_area_sqft': plot_area_sqft,
        'builtup_area_sqft': builtup_area_sqft,
        'floors': floors,
        'has_b_khata': has_b_khata,
        'breakdown': {
            'municipal_scrutiny_fee': scrutiny_fee,
            'statutory_cess_rwh': statutory_cess,
            'betterment_levy': betterment_fee,
            'autodcr_drafting_fee': cad_drafting_fee,
            'architect_liaisoning_fee': liaisoning_fee
        },
        'total_estimated': total_estimated,
        'turnaround_estimate': '14-21 Business Days (Sakala SLA Guarantee)'
    })


@public_bp.route('/leads', methods=['POST'])
def submit_lead():
    """Capture booking consultation / lead inquiry."""
    data = request.get_json() or {}
    full_name = data.get('full_name', '').strip()
    email = data.get('email', '').strip()
    phone = data.get('phone', '').strip()

    if not full_name or not phone:
        return jsonify({'error': 'Name and phone number are required'}), 400

    lead = Lead(
        full_name=full_name,
        email=email or 'not-provided@client.com',
        phone=phone,
        plot_location=data.get('plot_location', ''),
        plot_dimensions=data.get('plot_dimensions', ''),
        service_id=data.get('service_id'),
        service_title=data.get('service_title', 'General Building Plan Consultation'),
        message=data.get('message', ''),
        status='new'
    )
    db.session.add(lead)
    db.session.commit()

    return jsonify({
        'message': 'Consultation request received successfully! Our senior architect will contact you within 2 hours.',
        'lead_id': lead.id
    }), 201


@public_bp.route('/blogs', methods=['GET'])
def get_blogs():
    """Retrieve published zoning knowledge hub articles."""
    blogs = BlogPost.query.filter_by(is_published=True).order_by(BlogPost.created_at.desc()).all()
    return jsonify({
        'blogs': [b.to_dict() for b in blogs]
    })


def _check_rate_limit(client_ip):
    now = time.time()
    q = _ip_hits[client_ip]
    while q and now - q[0] > _RATE_WINDOW_SEC:
        q.popleft()
    if len(q) >= _RATE_MAX_REQ:
        return False
    q.append(now)
    return True


def _call_ollama(messages, json_mode=False, num_predict=220):
    payload = {
        'model': OLLAMA_MODEL,
        'messages': messages,
        'stream': False,
        'keep_alive': '10m',
        'options': {
            'temperature': 0.2 if json_mode else 0.4,
            'num_predict': num_predict,
        }
    }
    if json_mode:
        payload['format'] = 'json'

    req = urllib.request.Request(
        OLLAMA_URL,
        data=json.dumps(payload).encode('utf-8'),
        headers={'Content-Type': 'application/json'},
        method='POST'
    )
    with urllib.request.urlopen(req, timeout=25) as resp:
        data = json.loads(resp.read().decode('utf-8'))
        return data.get('message', {}).get('content', '').strip()


@public_bp.route('/assistant/status', methods=['GET'])
def assistant_status():
    """Check whether local Ollama AI is reachable."""
    try:
        req = urllib.request.Request('http://127.0.0.1:11434/api/tags', method='GET')
        with urllib.request.urlopen(req, timeout=3) as resp:
            tags = json.loads(resp.read().decode('utf-8'))
            models = [m.get('name') for m in tags.get('models', [])]
            return jsonify({'online': True, 'model': OLLAMA_MODEL, 'available_models': models})
    except Exception:
        return jsonify({'online': False, 'model': OLLAMA_MODEL}), 200


@public_bp.route('/assistant', methods=['POST'])
def assistant_chat():
    """
    User-enabled bilingual AI assistant powered by local Ollama (qwen2.5:1.5b).
    Supports 'qa' (conversational guidance) and 'extract' (plot parameter JSON).
    """
    client_ip = request.headers.get('CF-Connecting-IP') or request.headers.get('X-Forwarded-For', '').split(',')[0].strip() or request.remote_addr or 'unknown'
    if not _check_rate_limit(client_ip):
        return jsonify({'error': 'Too many requests. Please wait a minute before asking again.'}), 429

    data = request.get_json() or {}
    user_msg = (data.get('message') or '').strip()
    mode = data.get('mode', 'qa')

    if not user_msg:
        return jsonify({'error': 'Please enter a question or description.'}), 400
    if len(user_msg) > 600:
        return jsonify({'error': 'Message is too long (max 600 characters).'}), 400

    if mode == 'extract':
        locality_ids = ', '.join(item['id'] for item in BENGALURU_JURISDICTION_REGISTRY)
        extract_prompt = (
            "Extract Bengaluru plot parameters from the user's text into strict JSON with keys: "
            f"locality_id (one of [{locality_ids}], default 'whitefield'), "
            "plot_width (number in feet, default 30), plot_length (number in feet, default 40), "
            "road_width (number in feet, default 30), floors (integer 1-5, default 3), "
            "building_type ('Residential', 'Commercial', or 'Mixed', default 'Residential'), "
            "has_b_khata (boolean, default false). Output ONLY valid JSON."
        )
        try:
            raw = _call_ollama(
                [
                    {'role': 'system', 'content': extract_prompt},
                    {'role': 'user', 'content': user_msg}
                ],
                json_mode=True,
                num_predict=140
            )
            parsed = json.loads(raw)
            return jsonify({'extracted': parsed, 'model': OLLAMA_MODEL})
        except Exception:
            return jsonify({'error': 'Could not parse plot details right now. Please enter them manually below.'}), 503

    services = Service.query.filter_by(is_active=True).order_by(Service.display_order.asc()).all()
    service_names = ', '.join(s.title for s in services[:12]) if services else (
        'Building Plan Sanction, Sanction Plan Drawing, Cost Estimation for Bank Loan, '
        'Modification Drawing, e-Khata & Property Transfer, Structural Design, Turnkey Construction'
    )

    system_prompt = (
        "You are the helpful front-desk assistant for Sri Sai Enterprises (ಶ್ರೀ ಸಾಯಿ ಎಂಟರ್ ಪ್ರೈಸಸ್), "
        "a Bengaluru architectural drafting & civil engineering firm established in 1989 (37+ years, 23,000+ sanctions). "
        "Leadership: S M Thyagaraja (Draftsman Civil, COA Reg. CA/2009/44120) and Er. Prasanna Kumar (Structural Engineer). "
        "Office: #3309, 1st Main Road, Gayathrinagar, Bengaluru - 560021 (Opp. More Retail Store). "
        "Hours: Mon-Sat 9:30 AM - 7:30 PM. Phone: 94480 54185 / 080-23325509. Email: smthyagaraj@gmail.com. "
        f"Services: {service_names}. "
        "Rules: Be concise (3-5 sentences max), polite, and clear. Answer in English or Kannada if the user writes in Kannada. "
        "Never invent exact municipal fees or FAR numbers; tell the user to use the Sanction & Fee Estimator on the page or call 94480 54185."
    )

    history = data.get('history') or []
    messages = [{'role': 'system', 'content': system_prompt}]
    for item in history[-4:]:
        role = item.get('role')
        content = (item.get('content') or '').strip()[:400]
        if role in ('user', 'assistant') and content:
            messages.append({'role': role, 'content': content})
    messages.append({'role': 'user', 'content': user_msg})

    try:
        reply = _call_ollama(messages, json_mode=False, num_predict=220)
        return jsonify({'reply': reply, 'model': OLLAMA_MODEL})
    except Exception:
        return jsonify({
            'reply': (
                'Our AI assistant is temporarily busy. For immediate help with building plan sanctions, '
                'e-Khata, or bank estimations, please call 94480 54185 / 080-23325509 or submit the Enquiry form.'
            ),
            'fallback': True
        }), 200
