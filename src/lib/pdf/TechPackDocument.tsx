import { Document, Page, Path, Svg, Text, View } from "@react-pdf/renderer";
import type { ReactNode } from "react";
import { FLAT_DRAWINGS } from "@/components/studio/tech-pack/flats";
import type { Garment } from "@/components/ui/GarmentPlaceholder";
import type { FlatCallout, TechPack } from "../types";
import { facesFor, FacesContext, printableContent, useFaces } from "./faces";
import { estimateMeasure, type Measure } from "./layout";
import { flatStroke, PdfDots, PdfFlat, SEAM_DASH } from "./PdfFlat";
import {
  bomCells,
  bomColumns,
  CELL,
  cellPadX,
  contentHeight,
  FIRST_TABLE_WIDTH,
  FLATS_PANEL,
  headerHeight,
  LOOK_NAME,
  lookNameType,
  measurementCells,
  measurementColumns,
  packDate,
  planTechPackPages,
  printableBom,
  printableMeasurements,
  SECTION,
  TP_CONTENT,
  TP_FOOTER,
  TP_HEADER,
  TP_MARGIN,
  type LookNameType,
  type RowRange,
  type TableColumn,
} from "./tech-pack-layout";
import { PDF_COLORS } from "./theme";

// The tech pack PDF (docs/SCREENS.md §10, TechPack.dc.html): A4 landscape (./tech-pack-layout.ts
// says why), every page headed with the project and the look. The first page has the front
// and back flats on the dotted board with the pack's callouts, and beside them the
// measurement chart (sizes as columns, the sample size highlighted, the tolerance) and the
// bill of materials; long tables continue on full-width pages, their header repeated. Printed
// on white in the Studio's ink and indigo, with mono for every measurement and quantity.

export interface TechPackDocumentProps {
  project: { title: string; garment: Garment };
  owner: { fullName: string; discipline: string };
  pack: TechPack;
  /** Text widths, to fit the look name (the renderer passes the fonts' own; an estimate otherwise). */
  measure?: Measure;
}

const C = PDF_COLORS;

function Header({ project, owner, pack, name, height }: TechPackDocumentProps & { name: LookNameType; height: number }) {
  const faces = useFaces();
  const date = packDate(pack.updated_at);
  return (
    <View
      style={{
        height,
        marginBottom: TP_HEADER.gap,
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "flex-end",
        borderBottomWidth: TP_HEADER.rule,
        borderBottomColor: C.ink,
        paddingBottom: TP_HEADER.padBottom,
      }}
    >
      <View style={{ gap: TP_HEADER.nameGap, width: LOOK_NAME.width }}>
        <Text style={{ fontSize: 10, lineHeight: 1.3, color: C.ink2 }}>{project.title}</Text>
        {/* The whole name, fitted (lookNameType): it names the garment for the factory. */}
        <Text
          style={{
            fontFamily: faces.serif,
            fontSize: name.size,
            lineHeight: name.lines > 1 ? LOOK_NAME.lineHeight : 1,
          }}
        >
          {pack.look_name}
        </Text>
      </View>
      <View style={{ alignItems: "flex-end", gap: 3, fontSize: 9, color: C.ink2 }}>
        <Text style={{ color: C.ink }}>{`${owner.fullName}, ${owner.discipline.toLowerCase()}`}</Text>
        <Text>{`Sample size ${pack.sample_size}, measurements in cm`}</Text>
        {date ? (
          <Text>
            {"Updated "}
            <Text style={{ fontFamily: faces.mono }}>{date}</Text>
          </Text>
        ) : null}
      </View>
    </View>
  );
}

function Footer() {
  const faces = useFaces();
  return (
    <View
      fixed
      style={{
        position: "absolute",
        left: TP_MARGIN,
        right: TP_MARGIN,
        bottom: TP_MARGIN,
        height: TP_FOOTER.height,
        flexDirection: "row",
        justifyContent: "space-between",
        fontSize: 7.5,
        color: C.chalk,
      }}
    >
      <Text>Made with Notch</Text>
      <Text
        style={{ fontFamily: faces.mono }}
        render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`}
      />
    </View>
  );
}

// ---------------------------------------------------------------------------------------
// Flats
// ---------------------------------------------------------------------------------------

/** A flat's box on the board: the builder's 190 x 266, at 72%. */
const FLAT_BOX = { width: 136, height: 190.4 } as const;

/** The callouts on one flat, each a mono indigo label on a board chip centered on its point. */
function Callouts({ callouts, side }: { callouts: FlatCallout[]; side: FlatCallout["flat"] }) {
  const faces = useFaces();
  return (
    <>
      {callouts
        .filter((callout) => callout.flat === side)
        .map((callout) => {
          // The chip's width: mono 8pt advances 4.8pt a character, plus its padding.
          const width = callout.label.length * 4.8 + 6;
          return (
            <Text
              key={`${callout.flat}-${callout.label}`}
              style={{
                position: "absolute",
                left: callout.x * FLAT_BOX.width - width / 2,
                top: callout.y * FLAT_BOX.height - 6,
                width,
                textAlign: "center",
                fontFamily: faces.mono,
                fontSize: 8,
                lineHeight: 1.5,
                color: C.indigo,
                backgroundColor: C.board,
              }}
            >
              {callout.label}
            </Text>
          );
        })}
    </>
  );
}

function Figure({ caption, children }: { caption: string; children: ReactNode }) {
  return (
    <View style={{ alignItems: "center", gap: 8, width: FLAT_BOX.width + 12 }}>
      <View style={{ width: FLAT_BOX.width, height: FLAT_BOX.height, position: "relative" }}>{children}</View>
      <Text style={{ fontSize: 9, color: C.ink2, textAlign: "center" }}>{caption}</Text>
    </View>
  );
}

/** The flats panel (TechPack.dc.html:44-60): front with its measure lines, back with its seams. */
function Flats({ garment, callouts, height }: { garment: Garment; callouts: FlatCallout[]; height: number }) {
  const drawing = FLAT_DRAWINGS[garment];
  const strokeWidth = flatStroke(FLAT_BOX.height, 0.85);
  return (
    <View
      style={{
        width: FLATS_PANEL.width,
        height,
        backgroundColor: C.board,
        borderWidth: 0.75,
        borderColor: C.line,
        position: "relative",
        flexDirection: "row",
        justifyContent: "space-around",
        alignItems: "center",
      }}
    >
      <PdfDots width={FLATS_PANEL.width - 1.5} height={height - 1.5} />
      <Figure caption="Front">
        <PdfFlat garment={garment} height={FLAT_BOX.height} stroke={C.ink} strokeWidth={strokeWidth} dashedSeams>
          {drawing.measureLines.map((line) => (
            <Path key={line.d} d={line.d} fill="none" stroke={C.indigo} strokeWidth={strokeWidth * 0.875} />
          ))}
        </PdfFlat>
        <Callouts callouts={callouts} side="front" />
      </Figure>
      <Figure caption={drawing.backCaption}>
        <Svg viewBox="0 0 100 140" width={FLAT_BOX.width} height={FLAT_BOX.height}>
          <Path d={drawing.backOutline} fill="none" stroke={C.ink} strokeWidth={strokeWidth} />
          {drawing.backLines.map((line) => (
            <Path key={line} d={line} fill="none" stroke={C.ink} strokeWidth={strokeWidth} />
          ))}
          {drawing.backSeams.map((line) => (
            <Path key={line} d={line} fill="none" stroke={C.ink} strokeWidth={strokeWidth} strokeDasharray={SEAM_DASH} />
          ))}
        </Svg>
        <Callouts callouts={callouts} side="back" />
      </Figure>
    </View>
  );
}

// ---------------------------------------------------------------------------------------
// Tables
// ---------------------------------------------------------------------------------------

function Table({
  columns,
  rows,
}: {
  columns: TableColumn[];
  rows: string[][];
}) {
  const faces = useFaces();
  const cell = (column: TableColumn) =>
    ({
      width: column.width,
      paddingVertical: CELL.padY,
      paddingHorizontal: cellPadX(column),
      textAlign: column.align,
      backgroundColor: column.sample ? C.indigoSoft : undefined,
    }) as const;
  return (
    <View style={{ backgroundColor: C.card, borderWidth: 0.75, borderColor: C.line }}>
      <View style={{ flexDirection: "row", borderBottomWidth: 1, borderBottomColor: C.ink }}>
        {columns.map((column) => (
          <Text key={column.key} style={{ ...cell(column), fontSize: CELL.size, fontWeight: 600, lineHeight: CELL.lineHeight }}>
            {column.label}
          </Text>
        ))}
      </View>
      {rows.map((cells, index) => (
        <View
          key={index}
          wrap={false}
          style={{
            flexDirection: "row",
            borderBottomWidth: index === rows.length - 1 ? 0 : 0.75,
            borderBottomColor: C.lineSoft,
          }}
        >
          {cells.map((text, column) => (
            <Text
              key={columns[column].key}
              style={{
                ...cell(columns[column]),
                fontFamily: columns[column].mono ? faces.mono : faces.sans,
                fontSize: CELL.size,
                lineHeight: CELL.lineHeight,
              }}
            >
              {text}
            </Text>
          ))}
        </View>
      ))}
    </View>
  );
}

function SectionTitle({ children }: { children: string }) {
  return (
    <Text style={{ fontSize: 12, fontWeight: 600, height: SECTION.title, marginBottom: SECTION.titleGap }}>{children}</Text>
  );
}

// ---------------------------------------------------------------------------------------
// The document
// ---------------------------------------------------------------------------------------

export function TechPackDocument(props: TechPackDocumentProps) {
  // Emoji left out (no face draws them); the faces for whatever else the text holds.
  const { project, owner, pack } = printableContent({ project: props.project, owner: props.owner, pack: props.pack });
  const measure = props.measure ?? estimateMeasure;
  const faces = facesFor({ project, owner, pack });
  const name = lookNameType(pack.look_name, measure);
  const header = headerHeight(name);
  const height = contentHeight(header);
  const measurements = printableMeasurements(pack.measurements);
  const bom = printableBom(pack.bom);
  const pages = planTechPackPages(measurements, bom, pack.sizes, pack.sample_size, height);
  const slice = <T,>(list: T[], range: RowRange | null) => (range ? list.slice(range[0], range[1]) : []);

  return (
    <FacesContext value={faces}>
    <Document
      title={`${pack.look_name}, tech pack`}
      author={owner.fullName}
      subject={project.title}
      creator="Notch"
      producer="Notch"
      language="en"
    >
      {pages.map((page, index) => {
        const width = page.flats ? FIRST_TABLE_WIDTH : TP_CONTENT.width;
        const measureColumns = measurementColumns(pack.sizes, pack.sample_size, width);
        const measureRows = slice(measurements, page.measurements).map((row) => measurementCells(row, pack.sizes));
        const bomRows = slice(bom, page.bom).map(bomCells);
        const measuresContinue = page.measurements !== null && page.measurements[0] > 0;
        const bomContinues = page.bom !== null && page.bom[0] > 0;
        const lastMeasures = page.measurements !== null && page.measurements[1] === measurements.length;
        const empty = measurements.length === 0 && bom.length === 0;
        return (
          <Page
            key={index}
            size="A4"
            orientation="landscape"
            style={{
              backgroundColor: C.page,
              color: C.ink,
              fontFamily: faces.sans,
              padding: TP_MARGIN,
              paddingBottom: TP_MARGIN + TP_FOOTER.height + TP_FOOTER.gap,
            }}
          >
            <Header project={project} owner={owner} pack={pack} name={name} height={header} />
            <View style={{ flexDirection: "row", gap: FLATS_PANEL.gap, height }}>
              {page.flats ? <Flats garment={project.garment} callouts={pack.flats.callouts} height={height} /> : null}
              <View style={{ width }}>
                {measureRows.length > 0 ? (
                  <View>
                    <SectionTitle>{measuresContinue ? "Measurements, cm, continued" : "Measurements, cm"}</SectionTitle>
                    <Table columns={measureColumns} rows={measureRows} />
                    {lastMeasures ? (
                      <Text style={{ fontSize: 9, color: C.ink2, marginTop: 6 }}>
                        {`Sample size ${pack.sample_size} highlighted`}
                      </Text>
                    ) : null}
                  </View>
                ) : null}
                {bomRows.length > 0 ? (
                  <View style={{ marginTop: measureRows.length > 0 ? SECTION.gap : 0 }}>
                    <SectionTitle>{bomContinues ? "Bill of materials, continued" : "Bill of materials"}</SectionTitle>
                    <Table columns={bomColumns(width)} rows={bomRows} />
                  </View>
                ) : null}
                {empty && page.flats ? (
                  <Text style={{ fontSize: 10, color: C.ink2 }}>No measurements or materials listed.</Text>
                ) : null}
              </View>
            </View>
            <Footer />
          </Page>
        );
      })}
    </Document>
    </FacesContext>
  );
}
