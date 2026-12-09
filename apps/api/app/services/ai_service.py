import json
import re
from typing import Literal

from openai import AsyncOpenAI

from app.core.config import get_settings
from app.schemas.clinical_note import StructurePreviewResponse, SymptomItem

SYMPTOM_LEXICON: list[tuple[str, list[str], int]] = [
    ("Insomnio", ["insomnio", "no duerme", "dormir mal", "despertar nocturno", "insomnia"], 7),
    ("Ansiedad", ["ansiedad", "ansioso", "preocupacion", "nervios", "anxiety"], 6),
    ("Ataques de pánico", ["panico", "pánico", "taquicardia", "ahogo", "panic"], 8),
    ("Ánimo depresivo", ["tristeza", "depresion", "depresión", "apatia", "desgano", "depressed"], 7),
    ("Ideación", ["ideacion", "ideación", "autolesion", "suicida", "suicidal"], 9),
    ("Estrés laboral", ["estres", "estrés", "burnout", "sobrecarga", "stress"], 6),
    ("Irritabilidad", ["irritabilidad", "enojo", "ira", "frustracion", "irritable"], 5),
]


def _extract_symptoms_heuristic(raw_content: str) -> list[SymptomItem]:
    normalized = raw_content.lower()
    extracted: list[SymptomItem] = []
    for label, keywords, base_intensity in SYMPTOM_LEXICON:
        if any(re.search(rf"\b{re.escape(kw)}", normalized) for kw in keywords):
            intensity = base_intensity
            if any(mod in normalized for mod in ("severo", "intenso", "grave", "alto", "constante")):
                intensity = min(10, base_intensity + 2)
            elif any(mod in normalized for mod in ("leve", "ligero", "moderado")):
                intensity = max(2, base_intensity - 2)
            extracted.append(SymptomItem(name=label, intensity=intensity))
    return extracted


def _structure_heuristic(
    raw_content: str,
    note_format: Literal["SOAP", "DAP"],
) -> StructurePreviewResponse:
    cleaned = " ".join(raw_content.strip().split())
    summary = cleaned[:220] + ("..." if len(cleaned) > 220 else "")
    symptoms = _extract_symptoms_heuristic(cleaned)

    if note_format == "SOAP":
        structured = {
            "S": f"Paciente refiere: {cleaned}",
            "O": "Observación clínica registrada durante la sesión; discurso coherente y evaluable.",
            "A": (
                "Síntomas detectados: " + ", ".join(f"{s.name} ({s.intensity}/10)" for s in symptoms)
                if symptoms
                else "Evolución clínica estable sin síntomas críticos etiquetados automáticamente."
            ),
            "P": "Continuar seguimiento terapéutico, validar adherencia y revisar objetivos en la próxima sesión.",
        }
    else:
        structured = {
            "D": f"Datos de sesión: {cleaned}",
            "A": (
                "Evaluación clínica con presencia de: "
                + ", ".join(f"{s.name} ({s.intensity}/10)" for s in symptoms)
                if symptoms
                else "Evaluación clínica general sin signos de alarma aguda."
            ),
            "P": "Plan de intervención: reforzar estrategias de afrontamiento y agendar control.",
        }

    return StructurePreviewResponse(
        note_format=note_format,
        structured_content=structured,
        context_summary=summary,
        extracted_symptoms=symptoms,
        ai_provider="heuristic-fallback",
    )


async def structure_clinical_note(
    raw_content: str,
    note_format: Literal["SOAP", "DAP"] = "SOAP",
) -> StructurePreviewResponse:
    """Structure raw clinical notes into SOAP/DAP and extract symptoms via OpenAI or fallback."""
    # HINT (Estudiantes): Patrón de degradación elegante (Graceful Degradation):
    # Si no hay OPENAI_API_KEY configurada o falla la red, el sistema usa `_structure_heuristic`
    # para que puedan desarrollar y probar todo el flujo sin gastar créditos ni depender de internet.
    # Ejercicio futuro (Cruce Bibliográfico / RAG): inyectar aquí fragmentos recuperados de
    # manuales clínicos (ej. DSM-5 / guías TCC usando pgvector) para sugerir planes de intervención.
    settings = get_settings()
    if not settings.OPENAI_API_KEY:
        return _structure_heuristic(raw_content, note_format)

    client = AsyncOpenAI(api_key=settings.OPENAI_API_KEY)
    keys_hint = (
        '"S", "O", "A", "P"' if note_format == "SOAP" else '"D", "A", "P"'
    )
    prompt = (
        f"Eres un asistente clínico para psicoterapeutas. Convierte la nota cruda en formato {note_format} "
        f"con claves exactas {{{keys_hint}}}, genera un context_summary breve (máximo 2 líneas) para la "
        f"próxima sesión, y extrae una lista de síntomas clave en español con intensidad de 1 a 10. "
        "Responde únicamente en JSON con las claves: structured_content, context_summary, extracted_symptoms "
        "(cada elemento con name e intensity).\n\n"
        f"Nota cruda:\n{raw_content}"
    )

    try:
        response = await client.chat.completions.create(
            model=settings.OPENAI_MODEL,
            messages=[
                {"role": "system", "content": "Responde exclusivamente con JSON válido."},
                {"role": "user", "content": prompt},
            ],
            response_format={"type": "json_object"},
            temperature=0.2,
        )
        content = response.choices[0].message.content or "{}"
        data = json.loads(content)
        symptoms = [
            SymptomItem(
                name=str(item.get("name", "Síntoma"))[:120],
                intensity=max(1, min(10, int(item.get("intensity", 5)))),
            )
            for item in data.get("extracted_symptoms", [])
            if isinstance(item, dict) and item.get("name")
        ]
        return StructurePreviewResponse(
            note_format=note_format,
            structured_content={
                str(k): str(v) for k, v in (data.get("structured_content") or {}).items()
            },
            context_summary=str(data.get("context_summary") or raw_content[:200]),
            extracted_symptoms=symptoms,
            ai_provider=f"openai:{settings.OPENAI_MODEL}",
        )
    except Exception:
        return _structure_heuristic(raw_content, note_format)
