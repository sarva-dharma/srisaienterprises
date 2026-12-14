import re
import secrets
from flask import Blueprint, request, jsonify, session
from backend.database import db
from backend.models import User, Project

auth_bp = Blueprint('auth_bp', __name__)

@auth_bp.route('/register', methods=['POST'])
def register():
    data = request.get_json() or {}
    name = data.get('name', '').strip()
    email = data.get('email', '').strip().lower()
    password = data.get('password', '')
    phone = data.get('phone', '').strip()

    if not name or not email or not password:
        return jsonify({'error': 'Name, email, and password are required'}), 400

    if User.query.filter_by(email=email).first():
        return jsonify({'error': 'An account with this email already exists'}), 400

    user = User(
        name=name,
        email=email,
        phone=phone,
        role='client'
    )
    user.set_password(password)
    db.session.add(user)
    db.session.commit()

    session['user_id'] = user.id
    session['user_role'] = user.role
    session['user_email'] = user.email

    return jsonify({
        'message': 'Registration successful',
        'user': user.to_dict()
    }), 201


@auth_bp.route('/login', methods=['POST'])
def login():
    data = request.get_json() or {}
    email = data.get('email', '').strip().lower()
    password = data.get('password', '')

    if not email or not password:
        return jsonify({'error': 'Email and password are required'}), 400

    user = User.query.filter_by(email=email).first()
    if not user or not user.check_password(password):
        return jsonify({'error': 'Invalid email or password'}), 401

    session['user_id'] = user.id
    session['user_role'] = user.role
    session['user_email'] = user.email

    return jsonify({
        'message': 'Login successful',
        'user': user.to_dict()
    })


@auth_bp.route('/me', methods=['GET'])
def get_current_user():
    user_id = session.get('user_id')
    if not user_id:
        return jsonify({'authenticated': False, 'user': None})

    user = User.query.get(user_id)
    if not user:
        session.clear()
        return jsonify({'authenticated': False, 'user': None})

    return jsonify({
        'authenticated': True,
        'user': user.to_dict()
    })


@auth_bp.route('/logout', methods=['POST'])
def logout():
    session.clear()
    return jsonify({'message': 'Logged out successfully'})


def _normalize_phone(raw):
    digits = re.sub(r'\D', '', str(raw or ''))
    return digits[-10:] if len(digits) >= 10 else digits


@auth_bp.route('/client-start', methods=['POST'])
def client_start():
    """Passwordless quick start for new clients using only Name + 10-digit Mobile."""
    data = request.get_json() or {}
    name = (data.get('name') or '').strip()
    phone = _normalize_phone(data.get('phone'))

    if not name or len(phone) < 10:
        return jsonify({'error': 'Please enter your Full Name and a valid 10-digit Mobile Number.'}), 400

    # Match existing client by last 10 digits or create a passwordless client account
    user = None
    for candidate in User.query.filter_by(role='client').all():
        if _normalize_phone(candidate.phone) == phone:
            user = candidate
            break

    if not user:
        placeholder_email = f"{phone}@client.srisaienterprises.net"
        if User.query.filter_by(email=placeholder_email).first():
            placeholder_email = f"{phone}_{secrets.token_hex(2)}@client.srisaienterprises.net"
        user = User(name=name, email=placeholder_email, phone=phone, role='client')
        user.set_password(secrets.token_urlsafe(16))
        db.session.add(user)
        db.session.commit()
    elif name and user.name != name:
        user.name = name
        db.session.commit()

    session['user_id'] = user.id
    session['user_role'] = user.role
    session['user_email'] = user.email

    return jsonify({'message': 'Welcome! You can now submit your project details.', 'user': user.to_dict()})


@auth_bp.route('/client-login', methods=['POST'])
def client_login_with_file():
    """Passwordless returning-client login using Mobile Number + File/GBA Number."""
    data = request.get_json() or {}
    phone = _normalize_phone(data.get('phone'))
    file_no = (data.get('file_no') or '').strip()

    if len(phone) < 10 or not file_no:
        return jsonify({'error': 'Please enter both your 10-digit Mobile Number and File / GBA Number.'}), 400

    project = Project.query.filter(db.func.lower(Project.reference_no) == file_no.lower()).first()
    if not project:
        return jsonify({'error': 'No project found with that File / GBA Number.'}), 404

    owner = User.query.get(project.client_id)
    if not owner or _normalize_phone(owner.phone) != phone:
        return jsonify({'error': 'Mobile Number does not match this File / GBA Number.'}), 401

    session['user_id'] = owner.id
    session['user_role'] = owner.role
    session['user_email'] = owner.email

    return jsonify({'message': 'Signed in!', 'user': owner.to_dict(), 'project': project.to_dict(include_details=True)})
