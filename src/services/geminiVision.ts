import { GoogleGenAI, Type } from '@google/genai';
import type { VisionAnalysisResult } from '../db/schema.ts';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

export async function analyzeInspectionPhoto(
  base64Data: string,
  mimeType: string,
  assetType: string,
): Promise<VisionAnalysisResult> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error(
      'Computer vision service is not configured (GEMINI_API_KEY missing). Please enter verified inspection observations manually.',
    );
  }

  const cleanBase64 = base64Data.includes(',')
    ? base64Data.split(',')[1]
    : base64Data;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: {
      parts: [
        {
          inlineData: {
            mimeType,
            data: cleanBase64,
          },
        },
        {
          text: `You are assisting a civil infrastructure field inspector evaluating a ${assetType} photograph. Identify visible surface defects objectively without claiming structural failure certainty. Choose an observedCategory appropriate for ${assetType} (e.g., Potholes, Surface cracks, Road deformation, Waterlogging, Surface deterioration, Concrete cracks, Corrosion, Structural deterioration, Water damage, Visible deformation, Blockage, Erosion, Drainage obstruction, or No visible surface defect).`,
        },
      ],
    },
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          observedCategory: { type: Type.STRING },
          observedSeverity: {
            type: Type.STRING,
            description: 'Must be one of: low, moderate, high, critical',
          },
          indicators: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          summary: { type: Type.STRING },
          confidenceNote: { type: Type.STRING },
        },
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim());
  const validSeverities = ['low', 'moderate', 'high', 'critical'] as const;
  const sev = validSeverities.includes(parsed.observedSeverity)
    ? parsed.observedSeverity
    : 'moderate';

  return {
    observedCategory: parsed.observedCategory || 'Surface deterioration',
    observedSeverity: sev,
    indicators: Array.isArray(parsed.indicators) ? parsed.indicators : [],
    summary:
      parsed.summary ||
      'Visual inspection notes extracted; human inspector verification required.',
    confidenceNote:
      parsed.confidenceNote ||
      'AI-assisted screening only. Verify observations on site before scheduling repairs.',
    verifiedByInspector: false,
    analyzedAt: new Date().toISOString(),
  };
}
