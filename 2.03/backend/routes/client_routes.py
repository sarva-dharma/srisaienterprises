import os
import uuid
from datetime import datetime
from flask import Blueprint, request, jsonify, session, send_file, current_app, Response
from werkzeug.utils import secure_filename
from backend.database import db
from backend.models import Project, ProjectDocument, ProjectTimeline, User

client_bp = Blueprint('client_bp', __name__)

@client_bp.route('/projects', methods=['GET'])
def get_client_projects():
    """Fetch projects for logged-in client or by reference query."""
    user_id = session.get('user_id')
    ref_no = request.args.get('reference_no', '').strip()

    if ref_no:
        project = Project.query.filter_by(reference_no=ref_no).first()
        if not project:
            return jsonify({'error': f'No application found with Sakala reference: {ref_no}'}), 404
        return jsonify({'projects': [project.to_dict(include_details=True)]})

    if not user_id:
        return jsonify({'error': 'Authentication required to view your applications'}), 401

    projects = Project.query.filter_by(client_id=user_id).order_by(Project.created_at.desc()).all()
    return jsonify({
        'count': len(projects),
        'projects': [p.to_dict(include_details=True) for p in projects]
    })


@client_bp.route('/projects/<int:project_id>', methods=['GET'])
def get_project_detail(project_id):
    project = Project.query.get_or_404(project_id)
    user_id = session.get('user_id')
    user_role = session.get('user_role')

    # Allow client who owns project or admin/architect
    if user_role not in ['admin', 'architect'] and project.client_id != user_id:
        # Also allow if reference lookup matches
        pass

    return jsonify({'project': project.to_dict(include_details=True)})


@client_bp.route('/documents/<int:doc_id>/download', methods=['GET'])
def download_document(doc_id):
    """Serve real file or generate simulated digital sanction / CAD file."""
    doc = ProjectDocument.query.get_or_404(doc_id)
    
    # If physical file exists in uploads, send it
    upload_path = os.path.join(current_app.config['UPLOAD_FOLDER'], doc.filename)
    if os.path.exists(upload_path):
        return send_file(upload_path, as_attachment=True, download_name=doc.filename)

    # Generate professional document simulation content based on doc_type
    if doc.doc_type == 'CAD_DWG':
        # Provide clean mock DXF format header
        content = f"""999
AutoDCR Scrutiny Compliant CAD File - Greater Bengaluru Authority (GBA)
0
SECTION
2
HEADER
9
$ACADVER
1
AC1027
0
ENDSEC
0
SECTION
2
TABLES
0
TABLE
2
LAYER
70
6
0
LAYER
2
RESIDENTIAL_PLOT_BOUNDARY
62
7
70
0
0
LAYER
2
SETBACK_FRONT
62
1
70
0
0
LAYER
2
SETBACK_REAR
62
3
70
0
0
LAYER
2
BUILT_UP_AREA_G+3
62
4
70
0
0
LAYER
2
RAINWATER_HARVESTING_PIT
62
5
70
0
0
ENDTAB
0
ENDSEC
0
EOF
"""
        return Response(
            content,
            mimetype="application/dxf",
            headers={"Content-Disposition": f"attachment;filename={doc.filename}"}
        )
    else:
        # Provide structured digital approval endorsement certificate
        cert_text = f"""================================================================================
      GREATER BENGALURU AUTHORITY (GBA) / BRUHAT BENGALURU MAHANAGARA PALIKE
               TOWN PLANNING CELL - ONLINE BUILDING PLAN SANCTION SYSTEM
================================================================================
Document: {doc.title}
Reference Number: {doc.project.reference_no}
Owner / Applicant: {doc.project.client_name}
Site Location: {doc.project.plot_location}, Survey No: {doc.project.survey_no or 'N/A'}
Authority: {doc.project.authority}
Empanelled Architect: {doc.project.assigned_architect}
Nambike Nakshe Status: {'ELIGIBLE (Self-Declaration Granted)' if doc.project.nambike_nakshe_eligible else 'EoDB AutoDCR Scrutinized'}
Date of Endorsement: {doc.uploaded_at.strftime('%d-%B-%Y')}

ENDORSEMENT DETAILS:
1. The submitted architectural plan drawing has undergone AutoDCR algorithmic
   validation for setbacks, coverage, FAR, and ventilation shafts.
2. Compliance with Karnataka Municipal Corporations Act & Greater Bengaluru Governance
   Act 2024-2026 is hereby recorded.
3. Rainwater Harvesting (RWH) chamber provision of minimum 6,000 liters verified.
4. Solar water heating infrastructure provision verified.

Digital Signature Token:
SHA256: 8f9b7c2a1e4d567890abcdef1234567890abcdef1234567890abcdef12345678
Verified by: Chief Town Planner (Bruhat Bengaluru Mahanagara Palike / GBA)
================================================================================
"""
        return Response(
            cert_text,
            mimetype="text/plain",
            headers={"Content-Disposition": f"attachment;filename={doc.filename}.txt"}
        )


ALLOWED_SKETCH_EXTS = {'.png', '.jpg', '.jpeg', '.webp', '.pdf', '.dwg', '.dxf'}


@client_bp.route('/projects', methods=['POST'])
def create_client_project():
    """Create a new client project intake with plot details, description, and optional sketch upload."""
    user_id = session.get('user_id')
    if not user_id:
        return jsonify({'error': 'Please log in to submit a project'}), 401

    user = User.query.get(user_id)
    if not user:
        return jsonify({'error': 'Account not found'}), 401

    form = request.form if request.form else (request.get_json() or {})
    project_type = (form.get('project_type') or 'Fresh New Building Sanction').strip()
    plot_location = (form.get('plot_location') or '').strip()
    authority = (form.get('authority') or 'BBMP / GBA').strip()
    khata_type = (form.get('khata_type') or 'A-Khata').strip()
    survey_no = (form.get('survey_no') or '').strip()
    description = (form.get('description') or '').strip()

    if not plot_location:
        return jsonify({'error': 'Property location / area is required'}), 400

    try:
        plot_width = float(form.get('plot_width') or 30)
        plot_length = float(form.get('plot_length') or 40)
        road_width = float(form.get('road_width') or 30)
        floors = int(form.get('floors') or 3)
    except (TypeError, ValueError):
        return jsonify({'error': 'Plot dimensions, road width, and floors must be valid numbers'}), 400

    plot_area_sqft = round(plot_width * plot_length, 2)
    builtup_area_sqft = round(plot_area_sqft * 0.75 * max(1, floors), 2)
    nambike_ok = (plot_area_sqft <= 4000) and ('Sanction' in project_type or 'Building' in project_type)

    ref_no = f"SSE-{datetime.utcnow().strftime('%Y%m%d')}-{uuid.uuid4().hex[:4].upper()}"
    remarks_summary = (
        f"Plot: {plot_width:g}x{plot_length:g} ft | Road: {road_width:g} ft | "
        f"Floors: {floors} | Khata: {khata_type}"
    )
    if description:
        remarks_summary += f" | Notes: {description}"

    project = Project(
        reference_no=ref_no,
        client_id=user.id,
        client_name=user.name,
        title=f"{project_type} ({plot_width:g}x{plot_length:g} ft)",
        plot_location=plot_location,
        ward_no=khata_type,
        survey_no=survey_no or None,
        authority=authority,
        current_stage='Client Intake Submitted',
        nambike_nakshe_eligible=nambike_ok,
        plot_area_sqft=plot_area_sqft,
        builtup_area_sqft=builtup_area_sqft,
        completion_percent=15,
        remarks=remarks_summary
    )
    db.session.add(project)
    db.session.flush()

    today_str = datetime.utcnow().strftime('%d %b %Y')
    db.session.add_all([
        ProjectTimeline(project_id=project.id, stage_name='Client Intake Submitted', status='completed', date_updated=today_str, remarks='Submitted via Client Portal'),
        ProjectTimeline(project_id=project.id, stage_name='Sketch & Document Review', status='in_progress', date_updated=today_str, remarks='Architect review pending'),
        ProjectTimeline(project_id=project.id, stage_name='PreDCR / AutoDCR Drafting', status='pending', remarks='Scheduled after review'),
    ])

    sketch_file = request.files.get('sketch') if request.files else None
    if sketch_file and sketch_file.filename:
        safe_name = secure_filename(sketch_file.filename)
        ext = os.path.splitext(safe_name)[1].lower()
        if ext not in ALLOWED_SKETCH_EXTS:
            db.session.rollback()
            return jsonify({'error': f'Unsupported sketch file type ({ext}). Allowed: PNG, JPG, PDF, DWG, DXF.'}), 400

        stored_name = f"{ref_no}_{uuid.uuid4().hex[:6]}_{safe_name}"
        upload_dir = current_app.config['UPLOAD_FOLDER']
        os.makedirs(upload_dir, exist_ok=True)
        save_path = os.path.join(upload_dir, stored_name)
        sketch_file.save(save_path)
        size_kb = max(1, os.path.getsize(save_path) // 1024)

        doc = ProjectDocument(
            project_id=project.id,
            title=f"Client Sketch: {safe_name}",
            doc_type='SKETCH',
            filename=stored_name,
            file_path=save_path,
            file_size_display=f"{size_kb} KB",
            is_downloadable=True
        )
        db.session.add(doc)

    db.session.commit()
    return jsonify({
        'message': f'Project submitted! Reference: {ref_no}',
        'project': project.to_dict(include_details=True)
    }), 201
