/** A similarity transform: uniform scale, rotation, then translation. */
export interface Transform {
  x: number;
  y: number;
  scale: number;
  rot: number;
}

export interface Point {
  x: number;
  y: number;
}

export type FontKey = 'sans' | 'humanist' | 'serif' | 'slab' | 'mono';
export type Align = 'left' | 'center' | 'right';
export type Dash = 'solid' | 'dashed' | 'dotted';
export type ShapeKind = 'rect' | 'ellipse' | 'pill' | 'diamond' | 'line' | 'arrow';

/** x and y are the node's centre in its parent's space; w and h are in its own units. */
interface NodeBase extends Transform {
  id: string;
  parentId: string | null;
  w: number;
  h: number;
}

export interface SlideNode extends NodeBase {
  type: 'slide';
  title: string;
  notes: string;
  fill: string;
  stroke: string;
  strokeWidth: number;
}

export interface TextNode extends NodeBase {
  type: 'text';
  text: string;
  fontSize: number;
  font: FontKey;
  bold: boolean;
  italic: boolean;
  align: Align;
  color: string;
  lineHeight: number;
  /** false: the box hugs the text. true: text wraps at w. */
  wrap: boolean;
}

export interface ShapeNode extends NodeBase {
  type: 'shape';
  shape: ShapeKind;
  fill: string;
  stroke: string;
  strokeWidth: number;
  dash: Dash;
  radius: number;
}

export interface ImageNode extends NodeBase {
  type: 'image';
  assetId: string;
  name: string;
}

export interface StrokeNode extends NodeBase {
  type: 'stroke';
  /** Flat x,y pairs, relative to the node's centre. */
  points: number[];
  stroke: string;
  strokeWidth: number;
}

/**
 * Invisible frame that keeps coordinates small. The camera creates these while
 * zooming through empty space, so float64 never runs out of precision.
 */
export interface SectorNode extends NodeBase {
  type: 'sector';
}

export type SceneNode = SlideNode | TextNode | ShapeNode | ImageNode | StrokeNode | SectorNode;
export type ContentNode = Exclude<SceneNode, SectorNode>;
export type NodeType = SceneNode['type'];

export interface FlightSettings {
  /** van Wijk's rho. Higher climbs further out before diving back in. */
  arc: number;
  /** Multiplier on flight time: 2 is twice as slow. */
  pace: number;
}

export interface SceneData {
  rootId: string;
  rootLogScale: number;
  /** Parents before children; sibling order is stacking order, bottom first. */
  nodes: SceneNode[];
  slideOrder: string[];
  background: string;
  grid: boolean;
  flight: FlightSettings;
}

/** The camera lives in the local space of `anchorId`; w is the visible width there. */
export interface Camera {
  anchorId: string;
  x: number;
  y: number;
  w: number;
  rot: number;
}
