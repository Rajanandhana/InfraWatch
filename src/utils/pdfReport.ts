import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

export interface ReportRow {
  assetCode: string;
  assetName: string;
  assetType: string;
  district: string;
  constructionYear: number;
  currentCondition: string;
  riskScore: number;
  riskCategory: string;
  recommendedUrgency: string;
  lastInspectionDate: string;
}

export function exportAnalyticsPdf(params: {
  rows: ReportRow[];
  summary: {
    assetCount: number;
    inspectionCount: number;
    maintenanceCount: number;
    totalEstimatedExpenditure: number;
  };
  filtersLabel: string;
}) {
  const doc = new jsPDF({ orientation: 'landscape' });

  doc.setFillColor(20, 44, 69);
  doc.rect(0, 0, 297, 26, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.text('InfraWatch — Public Infrastructure Risk & Maintenance Report', 14, 13);
  doc.setFontSize(9);
  doc.text(
    `Generated: ${new Date().toLocaleString()}   |   Scope: ${params.filtersLabel}`,
    14,
    21,
  );

  doc.setTextColor(20, 44, 69);
  doc.setFontSize(10);
  doc.text(
    `Assets Evaluated: ${params.summary.assetCount}   |   Inspections Logged: ${params.summary.inspectionCount}   |   Maintenance Tasks: ${params.summary.maintenanceCount}   |   Estimated Expenditure: INR ${params.summary.totalEstimatedExpenditure.toLocaleString('en-IN')}`,
    14,
    35,
  );

  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'Methodological Note: Risk scores (0-100) represent relative deterioration priority from demonstration & inspection data; they do not guarantee structural failure predictions.',
    14,
    41,
  );

  autoTable(doc, {
    startY: 46,
    head: [
      [
        'Asset Code',
        'Infrastructure Name',
        'Category',
        'District',
        'Built',
        'Condition',
        'Risk Score',
        'Risk Tier',
        'Recommended Urgency',
        'Last Inspection',
      ],
    ],
    body: params.rows.map((r) => [
      r.assetCode,
      r.assetName,
      r.assetType.toUpperCase(),
      r.district,
      String(r.constructionYear),
      r.currentCondition.toUpperCase(),
      `${r.riskScore}/100`,
      r.riskCategory.toUpperCase(),
      r.recommendedUrgency,
      r.lastInspectionDate,
    ]),
    styles: { fontSize: 8, cellPadding: 2.5 },
    headStyles: { fillColor: [20, 44, 69], textColor: 255 },
    alternateRowStyles: { fillColor: [244, 247, 250] },
  });

  doc.save(`infrawatch-report-${new Date().toISOString().slice(0, 10)}.pdf`);
}
