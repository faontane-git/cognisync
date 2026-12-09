from sqlalchemy.orm import Session

from app.models.patient import Appointment, Patient


def recalculate_dropout_risk(db: Session, patient: Patient) -> Patient:
    """Compute therapeutic dropout risk from appointment cancellation and no-show history."""
    # HINT (Estudiantes): Actualmente es una heurística ponderada (tasa de cancelaciones/no-shows
    # + penalización si la última cita falló). Pueden evolucionar esta función a un modelo predictivo
    # (ej. regresión logística con scikit-learn usando intervalos entre sesiones y tendencia de síntomas).
    appointments = (
        db.query(Appointment)
        .filter(Appointment.patient_id == patient.id)
        .order_by(Appointment.scheduled_at.desc())
        .all()
    )

    relevant = [a for a in appointments if a.status in ("completed", "cancelled", "no_show")]
    if not relevant:
        patient.dropout_risk_score = 0.0
        patient.dropout_risk_level = "low"
        return patient

    missed = sum(1 for a in relevant if a.status in ("cancelled", "no_show"))
    no_shows = sum(1 for a in relevant if a.status == "no_show")
    recent_miss_bonus = 0.15 if relevant[0].status in ("cancelled", "no_show") else 0.0

    ratio = missed / len(relevant)
    score = min(1.0, round(ratio * 0.75 + (no_shows / len(relevant)) * 0.2 + recent_miss_bonus, 2))

    if score >= 0.55:
        level = "high"
    elif score >= 0.28:
        level = "medium"
    else:
        level = "low"

    patient.dropout_risk_score = score
    patient.dropout_risk_level = level
    return patient
