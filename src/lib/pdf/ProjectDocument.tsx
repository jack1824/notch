import { Document, Image, Page, Path, Text, View } from "@react-pdf/renderer";
import type { ComponentProps, ReactNode } from "react";
import { GARMENT_PATHS, type Garment } from "@/components/ui/GarmentPlaceholder";
import { NIGHT, strokeOn, WHITE } from "../color";
import type { ProjectPdfView } from "../data/pdf";
import type { ChapterView, PictureView } from "../data/public";
import type { PortfolioTemplate } from "../templates";
import { facesFor, FacesContext, printableContent, useFaces, type PdfFaces } from "./faces";
import {
  BLOCK_GAP,
  BODY,
  chapterHeading,
  COLUMN,
  CONTENT,
  COVER,
  COVER_TEXT,
  COVER_TILE,
  coverKickerSize,
  coverLayout,
  estimateMeasure,
  headingType,
  LINEUP,
  MARGIN,
  mixHex,
  PAGE,
  PALETTE_ROW,
  PALETTE_SWATCH,
  paragraphsOf,
  placePictures,
  planPages,
  RUNNING,
  TEXT_PAGE,
  textPageType,
  tileNeedsEdge,
  type ChapterPage,
  type Measure,
  type TileBox,
  type TitleType,
} from "./layout";
import { flatStroke, PdfFlat } from "./PdfFlat";
import { PDF_COLORS } from "./theme";

// The project PDF (docs/SCREENS.md §8): A4 landscape in the chosen template's look (its page
// and text colors, its headline face, the side its pictures sit on). The cover is the
// generator's preview page at full size (kicker, title, paragraph, the hero and two
// supporting pictures) with the student's name and discipline under it. Then the chapters as
// the public project page builds them (Portfolio.dc.html), one page each: the heading, the
// student's text, the mood board's named palette with hex values and the tech pack excerpt in
// a column beside the pictures. ./layout.ts plans the pages and places the pictures.
//
// Pictures are the student's stored images (prepared as JPEG by the caller, keyed by their
// src), or for items without a file the color tile with its garment flat, as on the public
// pages. A picture whose image could not be prepared falls back to its tile.

/** What react-pdf's Image takes as `src`: a prepared JPEG (a Blob in the browser, a Buffer in tests). */
export type PdfImageSource = Extract<ComponentProps<typeof Image>, { src: unknown }>["src"];

export interface ProjectDocumentProps {
  view: ProjectPdfView;
  template: PortfolioTemplate;
  images: ReadonlyMap<string, PdfImageSource>;
  /** Text widths, to fit the cover (the renderer passes the fonts' own; an estimate otherwise). */
  measure?: Measure;
}

interface Look {
  background: string;
  foreground: string;
  /** Hairlines between table rows. */
  soft: string;
  template: PortfolioTemplate;
}

function titleStyle(faces: PdfFaces, type: TitleType) {
  return {
    fontFamily: faces[type.font],
    fontSize: type.size,
    fontWeight: type.weight,
    lineHeight: type.lineHeight,
  } as const;
}

/** The small line over the cover title, set as the template sets its kicker (Generator.dc.html:88). */
function kickerStyle(faces: PdfFaces, template: PortfolioTemplate) {
  const base = { fontSize: coverKickerSize(template), lineHeight: COVER.kicker.lineHeight } as const;
  switch (template.kicker) {
    case "mono":
      return { ...base, fontFamily: faces.mono } as const;
    case "bold":
      return { ...base, fontWeight: 700 } as const;
    case "normal":
      return { ...base, opacity: 0.7 } as const;
  }
}

// ---------------------------------------------------------------------------------------
// Pictures
// ---------------------------------------------------------------------------------------

/** A hairline around a tile, drawn over it so the tile keeps its size. */
function Edge({ box, color }: { box: { width: number; height: number }; color: string }) {
  return (
    <View
      style={{ position: "absolute", left: 0, top: 0, width: box.width, height: box.height, borderWidth: 0.5, borderColor: color }}
    />
  );
}

function Tile({
  picture,
  images,
  box,
  edge,
}: {
  picture: PictureView;
  images: ReadonlyMap<string, PdfImageSource>;
  box: { width: number; height: number };
  /** A hairline color for a tile that would melt into the page; none when it stands out. */
  edge?: string;
}) {
  const image = picture.src ? images.get(picture.src) : undefined;
  if (image) {
    return (
      <View style={{ width: box.width, height: box.height, backgroundColor: picture.color, overflow: "hidden" }}>
        {/* react-pdf's Image, not an <img>: it has no alt (react-pdf writes no tagged PDF). */}
        {/* eslint-disable-next-line jsx-a11y/alt-text */}
        <Image src={image} style={{ width: box.width, height: box.height, objectFit: "cover" }} />
        {edge ? <Edge box={box} color={edge} /> : null}
      </View>
    );
  }
  // A color tile; the garment flat fills about two thirds of it (Main.dc.html:126-151).
  const flatHeight = Math.min(box.height * (2 / 3), ((box.width * 2) / 3) * 1.4);
  const light = strokeOn(picture.color) === "light";
  return (
    <View
      style={{
        width: box.width,
        height: box.height,
        backgroundColor: picture.color,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {picture.garment ? (
        <PdfFlat
          garment={picture.garment}
          height={flatHeight}
          stroke={light ? WHITE : NIGHT}
          strokeOpacity={light ? 0.85 : 0.8}
          strokeWidth={flatStroke(flatHeight)}
        />
      ) : null}
      {edge ? <Edge box={box} color={edge} /> : null}
    </View>
  );
}

/** The center-front line drawn on the tech pack flat (Portfolio.dc.html:84), where given. */
const CENTER_FRONT: Partial<Record<Garment, string>> = { dress: "M50 12 L50 132" };

/** The tech pack flat on the dark look tile (Portfolio.dc.html:83-84). */
function LookTile({ garment, box, edge }: { garment: Garment; box: { width: number; height: number }; edge?: string }) {
  const flatHeight = Math.min(box.height * 0.73, box.width * 0.73 * 1.4);
  const paths = GARMENT_PATHS[garment];
  const strokeWidth = flatStroke(flatHeight, 0.8);
  const center = CENTER_FRONT[garment];
  return (
    <View
      style={{
        width: box.width,
        height: box.height,
        backgroundColor: PDF_COLORS.lookTile,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <PdfFlat garment={garment} height={flatHeight} stroke={PDF_COLORS.lookLine} strokeWidth={strokeWidth} detail={false}>
        <Path
          d={paths.detail}
          fill="none"
          stroke={PDF_COLORS.lookLine}
          strokeWidth={strokeWidth}
          strokeDasharray={paths.seam ? "2 2" : undefined}
        />
        {center ? (
          <Path d={center} fill="none" stroke={PDF_COLORS.lookLine} strokeWidth={strokeWidth} strokeDasharray="2 2" />
        ) : null}
      </PdfFlat>
      {edge ? <Edge box={box} color={edge} /> : null}
    </View>
  );
}

function Placed({ box, children }: { box: TileBox; children: ReactNode }) {
  return <View style={{ position: "absolute", left: box.x, top: box.y }}>{children}</View>;
}

/** Pictures (and the tech pack flat first, when given) in a box of fixed size. */
function PictureArea({
  pictures,
  images,
  boxes,
  width,
  height,
  lookGarment,
  look,
}: {
  pictures: PictureView[];
  images: ReadonlyMap<string, PdfImageSource>;
  boxes: TileBox[];
  width: number;
  height: number;
  lookGarment: Garment | null;
  look: Look;
}) {
  const offset = lookGarment ? 1 : 0;
  return (
    <View wrap={false} style={{ width, height, position: "relative" }}>
      {lookGarment && boxes[0] ? (
        <Placed box={boxes[0]}>
          <LookTile
            garment={lookGarment}
            box={boxes[0]}
            edge={tileNeedsEdge(PDF_COLORS.lookTile, look.background) ? look.soft : undefined}
          />
        </Placed>
      ) : null}
      {pictures.map((picture, index) => {
        const box = boxes[index + offset];
        return box ? (
          <Placed key={`${picture.id}-${index}`} box={box}>
            <Tile
              picture={picture}
              images={images}
              box={box}
              edge={tileNeedsEdge(picture.color, look.background) ? look.soft : undefined}
            />
          </Placed>
        ) : null;
      })}
    </View>
  );
}

// ---------------------------------------------------------------------------------------
// Text
// ---------------------------------------------------------------------------------------

function Paragraphs({ body, size, lineHeight }: { body: string | null; size: number; lineHeight: number }) {
  const paragraphs = paragraphsOf(body);
  if (paragraphs.length === 0) return null;
  return (
    <View style={{ gap: size }}>
      {paragraphs.map((paragraph, index) => (
        <Text key={index} style={{ fontSize: size, lineHeight, opacity: 0.8 }}>
          {paragraph}
        </Text>
      ))}
    </View>
  );
}

/** The named palette (Portfolio.dc.html:65-70): a chip, the name and the hex value, in mono. */
function Palette({ chapter, look }: { chapter: ChapterView; look: Look }) {
  const faces = useFaces();
  if (!chapter.palette || chapter.palette.length === 0) return null;
  return (
    <View style={{ gap: PALETTE_ROW.gap, paddingTop: 6 }}>
      {chapter.palette.map((color) => (
        <View key={`${color.hex}-${color.name}`} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <View
            style={{
              width: PALETTE_ROW.chip,
              height: PALETTE_ROW.chip,
              backgroundColor: color.hex,
              // An edge where the chip is close to the page (Raw khadi on white).
              borderWidth: 0.5,
              borderColor: look.soft,
            }}
          />
          <Text style={{ fontFamily: faces.mono, fontSize: 8.5, width: 96 }}>{color.name}</Text>
          <Text style={{ fontFamily: faces.mono, fontSize: 8.5, opacity: 0.7 }}>{color.hex.toUpperCase()}</Text>
        </View>
      ))}
    </View>
  );
}

/** The palette as a row of swatches, under the text in a line-up's band (Runway). */
function PaletteSwatches({ chapter, look }: { chapter: ChapterView; look: Look }) {
  const faces = useFaces();
  if (!chapter.palette || chapter.palette.length === 0) return null;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: PALETTE_SWATCH.gap, rowGap: 8 }}>
      {chapter.palette.map((color) => (
        <View key={`${color.hex}-${color.name}`} style={{ width: PALETTE_SWATCH.width, minHeight: PALETTE_SWATCH.height, gap: 4 }}>
          <View
            style={{
              width: PALETTE_ROW.chip,
              height: PALETTE_ROW.chip,
              backgroundColor: color.hex,
              borderWidth: 0.5,
              borderColor: look.soft,
            }}
          />
          <Text style={{ fontFamily: faces.mono, fontSize: 8 }}>{color.name}</Text>
          <Text style={{ fontFamily: faces.mono, fontSize: 8, opacity: 0.7 }}>{color.hex.toUpperCase()}</Text>
        </View>
      ))}
    </View>
  );
}

/** The tech pack excerpt (Portfolio.dc.html:91-107): points of measure by size, in cm. */
function Excerpt({ chapter, look }: { chapter: ChapterView; look: Look }) {
  const faces = useFaces();
  const techPack = chapter.techPack;
  if (!techPack) return null;
  const cell = { paddingVertical: 6, paddingHorizontal: 5 } as const;
  const value = (number: number | undefined) => (number === undefined || Number.isNaN(number) ? "" : String(number));
  return (
    <View style={{ gap: BLOCK_GAP }}>
      <Text style={{ fontSize: BODY.size, lineHeight: BODY.lineHeight, opacity: 0.8 }}>Excerpt from the tech pack.</Text>
      <View>
        <View style={{ flexDirection: "row", borderBottomWidth: 1, borderBottomColor: look.foreground }}>
          <Text style={{ ...cell, flex: 1, fontSize: 9, fontWeight: 600 }}>Point of measure</Text>
          {techPack.sizes.map((size) => (
            <Text key={size} style={{ ...cell, width: 36, textAlign: "right", fontSize: 9, fontWeight: 600 }}>
              {size}
            </Text>
          ))}
          <Text style={{ ...cell, width: 36, textAlign: "right", fontSize: 9, fontWeight: 600 }}>Tol.</Text>
        </View>
        {techPack.rows.map((row, index) => (
          <View
            key={`${row.code}-${index}`}
            wrap={false}
            style={{
              flexDirection: "row",
              borderBottomWidth: index === techPack.rows.length - 1 ? 0 : 0.75,
              borderBottomColor: look.soft,
              fontFamily: faces.mono,
              fontSize: 8.5,
            }}
          >
            <Text style={{ ...cell, flex: 1 }}>{`${row.code}  ${row.name}`}</Text>
            {row.values.map((number, column) => (
              <Text key={column} style={{ ...cell, width: 36, textAlign: "right" }}>
                {value(number)}
              </Text>
            ))}
            <Text style={{ ...cell, width: 36, textAlign: "right" }}>{value(row.tolerance)}</Text>
          </View>
        ))}
      </View>
      <Text style={{ fontFamily: faces.mono, fontSize: 8, opacity: 0.7, marginTop: -6 }}>All measurements in cm</Text>
    </View>
  );
}

/** The column beside the pictures: heading, text, palette, and the tech pack excerpt. */
function Column({ chapter, page, look }: { chapter: ChapterView; page: ChapterPage; look: Look }) {
  const faces = useFaces();
  const heading = chapterHeading(chapter);
  const type = headingType(look.template, heading, COLUMN.width);
  return (
    <View style={{ width: COLUMN.width, gap: BLOCK_GAP }}>
      <Text style={titleStyle(faces, type)}>{heading}</Text>
      {page.text ? <Paragraphs body={chapter.body} size={BODY.size} lineHeight={BODY.lineHeight} /> : null}
      {page.text ? <Palette chapter={chapter} look={look} /> : null}
      {page.techPack ? <Excerpt chapter={chapter} look={look} /> : null}
    </View>
  );
}

// ---------------------------------------------------------------------------------------
// Pages
// ---------------------------------------------------------------------------------------

/**
 * The chapter's number and name, and the project title. A later page of the chapter reads
 * "continued": one the plan made (continued pictures), or one long text ran onto (react-pdf
 * numbers those as sub-pages of the planned page).
 */
function RunningHead({ chapter, continued, title }: { chapter: ChapterView; continued: boolean; title: string }) {
  const faces = useFaces();
  return (
    <View
      fixed
      style={{
        position: "absolute",
        top: MARGIN.top,
        left: MARGIN.x,
        right: MARGIN.x,
        height: RUNNING.height,
        flexDirection: "row",
        justifyContent: "space-between",
        fontSize: 7.5,
        opacity: 0.65,
      }}
    >
      <View style={{ maxWidth: "48%", flexDirection: "row", gap: 8 }}>
        <Text style={{ fontFamily: faces.mono }}>{chapter.number}</Text>
        <Text render={({ subPageNumber }) => `${chapter.label}${continued || subPageNumber > 1 ? ", continued" : ""}`} />
      </View>
      <Text style={{ maxWidth: "48%", textAlign: "right" }}>{title}</Text>
    </View>
  );
}

function RunningFoot({ name }: { name: string }) {
  const faces = useFaces();
  return (
    <View
      fixed
      style={{
        position: "absolute",
        bottom: MARGIN.bottom,
        left: MARGIN.x,
        right: MARGIN.x,
        height: RUNNING.height,
        flexDirection: "row",
        justifyContent: "space-between",
        fontSize: 7.5,
        opacity: 0.65,
      }}
    >
      <Text>{name}</Text>
      <Text
        style={{ fontFamily: faces.mono }}
        render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`}
      />
    </View>
  );
}

function ChapterSheet({
  view,
  page,
  look,
  images,
}: {
  view: ProjectPdfView;
  page: ChapterPage;
  look: Look;
  images: ReadonlyMap<string, PdfImageSource>;
}) {
  const faces = useFaces();
  const chapter = view.chapters[page.chapter];
  const { template } = look;
  const placement = placePictures(page, chapter, template);
  const lookGarment = placement?.lookTile ? (chapter.techPack?.garment ?? null) : null;
  const pictures = placement ? (
    <PictureArea
      pictures={page.pictures}
      images={images}
      boxes={placement.boxes}
      width={placement.width}
      height={placement.height}
      lookGarment={lookGarment}
      look={look}
    />
  ) : null;

  let content: ReactNode;
  if (page.arrangement === "none") {
    // A text page: the heading in the column, the text in a wider measure where the
    // pictures would be. Long text runs on to the next page. The heading leads on every
    // template: with no pictures there is no side for them to take.
    const heading = chapterHeading(chapter);
    const type = textPageType(chapter.body);
    content = (
      <View style={{ flexDirection: "row", gap: COLUMN.gap }}>
        <View style={{ width: COLUMN.width, gap: BLOCK_GAP }}>
          <Text style={titleStyle(faces, headingType(template, heading, COLUMN.width))}>{heading}</Text>
          <Palette chapter={chapter} look={look} />
        </View>
        <View style={{ width: TEXT_PAGE.width, paddingTop: 4 }}>
          <Paragraphs body={chapter.body} size={type.size} lineHeight={type.lineHeight} />
        </View>
      </View>
    );
  } else if (page.arrangement === "full") {
    content = pictures;
  } else if (page.arrangement === "lineup") {
    // Runway: the text in a band, the looks in one row under it.
    const heading = chapterHeading(chapter);
    content = (
      <View style={{ gap: LINEUP.gap }}>
        {page.text && placement ? (
          <View style={{ height: placement.band, flexDirection: "row", justifyContent: "space-between" }}>
            <Text
              style={{ ...titleStyle(faces, headingType(template, heading, LINEUP.headingWidth)), width: LINEUP.headingWidth }}
            >
              {heading}
            </Text>
            <View style={{ width: LINEUP.bodyWidth, gap: BLOCK_GAP }}>
              <Paragraphs body={chapter.body} size={BODY.size} lineHeight={BODY.lineHeight} />
              <PaletteSwatches chapter={chapter} look={look} />
            </View>
          </View>
        ) : null}
        {pictures}
      </View>
    );
  } else {
    content = (
      <View
        style={{
          flexDirection: template.direction === "row-reverse" ? "row-reverse" : "row",
          justifyContent: "space-between",
          alignItems: "flex-start",
        }}
      >
        <Column chapter={chapter} page={page} look={look} />
        {pictures}
      </View>
    );
  }

  return (
    <Page
      size="A4"
      orientation="landscape"
      style={{
        backgroundColor: look.background,
        color: look.foreground,
        fontFamily: faces.sans,
        paddingTop: CONTENT.y,
        paddingBottom: PAGE.height - CONTENT.y - CONTENT.height,
        paddingHorizontal: CONTENT.x,
      }}
    >
      <RunningHead chapter={chapter} continued={page.continued} title={view.project.title} />
      {content}
      <RunningFoot name={view.owner.fullName} />
    </Page>
  );
}

/** The cover's picture side (Generator.dc.html:42-44): the photo, or its color with the garment flat. */
function CoverHero({
  picture,
  images,
}: {
  picture: PictureView;
  images: ReadonlyMap<string, PdfImageSource>;
}) {
  const box = { width: COVER.hero, height: PAGE.height };
  const image = picture.src ? images.get(picture.src) : undefined;
  if (image || !picture.garment) return <Tile picture={picture} images={images} box={box} />;
  const light = strokeOn(picture.color) === "light";
  return (
    <View style={{ ...box, backgroundColor: picture.color, alignItems: "center", justifyContent: "center" }}>
      {/* The preview's flat: 238 of the page's 440, a 0.8 line, no construction line. */}
      <PdfFlat
        garment={picture.garment}
        height={238 * COVER.scale}
        stroke={light ? WHITE : NIGHT}
        strokeOpacity={light ? 0.85 : 0.8}
        strokeWidth={0.8}
        detail={false}
      />
    </View>
  );
}

/** "Aditi Rao, textile design, final year": the student's name and discipline under the cover's pictures. */
function creditOf(owner: ProjectPdfView["owner"]): { name: string; rest: string } {
  const rest = [owner.discipline.toLowerCase(), owner.year.toLowerCase()].filter(Boolean).join(", ");
  return { name: owner.fullName, rest: rest ? `, ${rest}` : "" };
}

function Cover({
  view,
  look,
  images,
  measure,
}: {
  view: ProjectPdfView;
  look: Look;
  images: ReadonlyMap<string, PdfImageSource>;
  measure: Measure;
}) {
  const faces = useFaces();
  const { template } = look;
  const { cover } = view;
  const credit = creditOf(view.owner);
  const layout = coverLayout(
    template,
    { title: view.project.title, body: cover.body, credit: credit.name + credit.rest, tiles: cover.supporting.length > 0 },
    measure,
  );
  return (
    <Page
      size="A4"
      orientation="landscape"
      wrap={false}
      style={{
        backgroundColor: look.background,
        color: look.foreground,
        fontFamily: faces.sans,
        // Runway's line-up is for chapters; its cover is the preview's spread (Generator.dc.html:89).
        flexDirection: template.direction === "row-reverse" ? "row-reverse" : "row",
      }}
    >
      <CoverHero picture={cover.hero} images={images} />
      <View style={{ width: COVER.text, height: PAGE.height, padding: COVER.padding, gap: COVER.gap }}>
        <Text style={kickerStyle(faces, template)}>{cover.kicker}</Text>
        <Text style={titleStyle(faces, layout.title)}>{view.project.title}</Text>
        {layout.bodyLines > 0 ? (
          <Text
            style={{
              fontSize: COVER.body.size,
              lineHeight: COVER.body.lineHeight,
              opacity: 0.8,
              maxLines: layout.bodyLines,
              textOverflow: "ellipsis",
            }}
          >
            {cover.body}
          </Text>
        ) : null}
        {cover.supporting.length > 0 ? (
          <View style={{ marginTop: "auto", flexDirection: "row", gap: COVER.tiles.gap }}>
            {cover.supporting.map((picture) => (
              <Tile
                key={picture.id}
                picture={{ ...picture, garment: null }}
                images={images}
                box={COVER_TILE}
                edge={tileNeedsEdge(picture.color, look.background) ? look.soft : undefined}
              />
            ))}
          </View>
        ) : null}
        <View
          style={{
            marginTop: cover.supporting.length > 0 ? 0 : "auto",
            width: COVER_TEXT.width,
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "flex-end",
            fontSize: COVER.credit.size,
            lineHeight: COVER.credit.lineHeight,
          }}
        >
          <Text style={{ width: COVER_TEXT.width - COVER.credit.made }}>
            <Text style={{ fontWeight: 600 }}>{credit.name}</Text>
            <Text style={{ opacity: 0.7 }}>{credit.rest}</Text>
          </Text>
          <Text style={{ fontSize: 7.5, opacity: 0.6 }}>Made with Notch</Text>
        </View>
      </View>
    </Page>
  );
}

/** The whole project PDF. */
export function ProjectDocument({ view: content, template, images, measure = estimateMeasure }: ProjectDocumentProps) {
  // Emoji left out (no face draws them); the faces for whatever else the text holds.
  const view = printableContent(content);
  const look: Look = {
    background: template.background,
    foreground: template.foreground,
    soft: mixHex(template.foreground, template.background, 0.78),
    template,
  };
  const pages = planPages(view.chapters, template);
  return (
    <FacesContext value={facesFor(view)}>
      <Document
        title={view.project.title}
        author={view.owner.fullName}
        subject={view.project.description || undefined}
        creator="Notch"
        producer="Notch"
        language="en"
      >
        {pages.map((page, index) =>
          page.kind === "cover" ? (
            <Cover key="cover" view={view} look={look} images={images} measure={measure} />
          ) : (
            <ChapterSheet key={index} view={view} page={page} look={look} images={images} />
          ),
        )}
      </Document>
    </FacesContext>
  );
}
