import type { CSSProperties, ReactElement } from "react";

export interface CircularGalleryItem {
  image: string;
  text?: string;
  description?: string;
  alt?: string;
}

export interface CircularGalleryProps {
  items?: readonly CircularGalleryItem[];
  bend?: number;
  itemSize?: number;
  itemAspect?: number;
  gap?: number;
  scrollEase?: number;
  wave?: number;
  fadeEdges?: number;
  autoScroll?: number;
  font?: string;
  fontUrl?: string;
  textColor?: string;
  borderRadius?: number;
  shadow?: number;
  scrollSpeed?: number;
  snap?: boolean;
  grayscale?: boolean;
  showTitles?: boolean;
  openOnClick?: boolean;
  intro?: boolean;
  dpr?: number;
  className?: string;
  style?: CSSProperties;
  onItemClick?: (item: CircularGalleryItem, index: number) => void;
  onReady?: () => void;
  onUnavailable?: () => void;
  onActiveChange?: (index: number) => void;
}

export default function CircularGallery(props: CircularGalleryProps): ReactElement;
