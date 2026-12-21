export type FileType = "pdf" | "ppt" | "video" | "xlsx";

export interface StageFile {
  type: FileType;
  label: string;
  url: string;
  downloadFilename: string;
}

export interface StageReportItem {
  id: string;
  stageNumber: string;
  zhTitle: string;
  enTitle: string;
  files: StageFile[];
}

export const SEVEN_STAGE_REPORTS: StageReportItem[] = [
  {
    id: "stage-1",
    stageNumber: "01",
    zhTitle: "立项申请",
    enTitle: "Project Brainstorming",
    files: [
      {
        type: "pdf",
        label: "PDF",
        url: "./reports/01-project-brainstorming.pdf",
        downloadFilename: "01-project-brainstorming.pdf",
      },
    ],
  },
  {
    id: "stage-2",
    stageNumber: "02",
    zhTitle: "需求挖掘",
    enTitle: "Need finding",
    files: [
      {
        type: "pdf",
        label: "PDF",
        url: "./reports/02-need-finding.pdf",
        downloadFilename: "02-need-finding.pdf",
      },
      {
        type: "ppt",
        label: "PPT",
        url: "./reports/02-need-finding.pptx",
        downloadFilename: "02-need-finding.pptx",
      },
    ],
  },
  {
    id: "stage-3",
    stageNumber: "03",
    zhTitle: "深入需求挖掘",
    enTitle: "Additional Needfinding",
    files: [
      {
        type: "pdf",
        label: "PDF",
        url: "./reports/03-additional-needfinding.pdf",
        downloadFilename: "03-additional-needfinding.pdf",
      },
      {
        type: "ppt",
        label: "PPT",
        url: "./reports/03-additional-needfinding.pptx",
        downloadFilename: "03-additional-needfinding.pptx",
      },
    ],
  },
  {
    id: "stage-4",
    stageNumber: "04",
    zhTitle: "低保真原型",
    enTitle: "Lo-Fi Prototyping",
    files: [
      {
        type: "pdf",
        label: "PDF",
        url: "./reports/04-lo-fi-prototyping.pdf",
        downloadFilename: "04-lo-fi-prototyping.pdf",
      },
      {
        type: "ppt",
        label: "PPT",
        url: "./reports/04-lo-fi-prototyping.pptx",
        downloadFilename: "04-lo-fi-prototyping.pptx",
      },
      {
        type: "video",
        label: "Video",
        url: "./videos/04-lo-fi-prototyping.mp4",
        downloadFilename: "04-lo-fi-prototyping.mp4",
      },
    ],
  },
  {
    id: "stage-5",
    stageNumber: "05",
    zhTitle: "初步用户测试",
    enTitle: "Initial User Testing",
    files: [
      {
        type: "pdf",
        label: "PDF",
        url: "./reports/05-initial-user-testing.pdf",
        downloadFilename: "05-initial-user-testing.pdf",
      },
      {
        type: "ppt",
        label: "PPT",
        url: "./reports/05-initial-user-testing.pptx",
        downloadFilename: "05-initial-user-testing.pptx",
      },
    ],
  },
  {
    id: "stage-6",
    stageNumber: "06",
    zhTitle: "高保真原型",
    enTitle: "Hi-Fi Prototyping",
    files: [
      {
        type: "pdf",
        label: "PDF",
        url: "./reports/06-hi-fi-prototyping.pdf",
        downloadFilename: "06-hi-fi-prototyping.pdf",
      },
      {
        type: "ppt",
        label: "PPT",
        url: "./reports/06-hi-fi-prototyping.pptx",
        downloadFilename: "06-hi-fi-prototyping.pptx",
      },
    ],
  },
  {
    id: "stage-7",
    stageNumber: "07",
    zhTitle: "启发式评估",
    enTitle: "Heuristic Evaluation",
    files: [
      {
        type: "xlsx",
        label: "XLSX",
        url: "./reports/07-heuristic-evaluation.xlsx",
        downloadFilename: "07-heuristic-evaluation.xlsx",
      },
      {
        type: "ppt",
        label: "PPT",
        url: "./reports/07-heuristic-evaluation.pptx",
        downloadFilename: "07-heuristic-evaluation.pptx",
      },
    ],
  },
];
