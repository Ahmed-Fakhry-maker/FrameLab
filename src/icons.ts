import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Group, loadSVGFromString } from "fabric";
import {
  Leaf, Flower2, Sprout, TreePine, Sun, Moon, Cloud, Droplets,
  Heart, Star, Sparkles, Smile, Zap, Flame, CircleCheck, ShieldCheck,
  ArrowRight, ArrowLeft, ArrowUp, ArrowDown, ArrowUpRight, MoveRight, Download, Upload,
  Search, Menu, Settings, Home, Mail, Phone, User, Users,
  Camera, Image, Music, Play, Bookmark, Calendar, MapPin, Globe,
  Briefcase, GraduationCap, Award, Trophy, Languages, Link, Building2, CodeXml, BookOpen, Target, Lightbulb, Handshake,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { named } from "./editor";

const entries: [string, string, string, LucideIcon, string][] = [
  ["leaf", "Leaf", "Nature", Leaf, "plant botanical"],
  ["flower", "Flower", "Nature", Flower2, "garden blossom"],
  ["sprout", "Sprout", "Nature", Sprout, "plant grow seed"],
  ["tree", "Tree", "Nature", TreePine, "forest pine"],
  ["sun", "Sun", "Nature", Sun, "weather light"],
  ["moon", "Moon", "Nature", Moon, "night"],
  ["cloud", "Cloud", "Nature", Cloud, "weather"],
  ["water", "Water", "Nature", Droplets, "rain drops"],
  ["heart", "Heart", "Symbols", Heart, "love like"],
  ["star", "Star", "Symbols", Star, "favorite rating"],
  ["sparkles", "Sparkles", "Symbols", Sparkles, "magic"],
  ["smile", "Smile", "Symbols", Smile, "happy face"],
  ["lightning", "Lightning", "Symbols", Zap, "energy bolt"],
  ["flame", "Flame", "Symbols", Flame, "fire hot"],
  ["check", "Check", "Symbols", CircleCheck, "done success"],
  ["shield", "Shield", "Symbols", ShieldCheck, "security safe"],
  ["arrow-right", "Arrow right", "Arrows", ArrowRight, "next"],
  ["arrow-left", "Arrow left", "Arrows", ArrowLeft, "back"],
  ["arrow-up", "Arrow up", "Arrows", ArrowUp, "top"],
  ["arrow-down", "Arrow down", "Arrows", ArrowDown, "bottom"],
  ["arrow-diagonal", "Arrow diagonal", "Arrows", ArrowUpRight, "external link"],
  ["long-arrow", "Long arrow", "Arrows", MoveRight, "next"],
  ["download", "Download", "Arrows", Download, "save"],
  ["upload", "Upload", "Arrows", Upload, "send"],
  ["search", "Search", "Interface", Search, "find magnify"],
  ["menu", "Menu", "Interface", Menu, "navigation"],
  ["settings", "Settings", "Interface", Settings, "gear controls"],
  ["home", "Home", "Interface", Home, "house"],
  ["mail", "Mail", "Interface", Mail, "email envelope"],
  ["phone", "Phone", "Interface", Phone, "call contact"],
  ["user", "User", "Interface", User, "person profile"],
  ["users", "Users", "Interface", Users, "people team"],
  ["camera", "Camera", "Media", Camera, "photo"],
  ["image", "Image", "Media", Image, "picture photo"],
  ["music", "Music", "Media", Music, "audio note"],
  ["play", "Play", "Media", Play, "video"],
  ["bookmark", "Bookmark", "Media", Bookmark, "save"],
  ["calendar", "Calendar", "Media", Calendar, "date event"],
  ["pin", "Map pin", "Media", MapPin, "location place"],
  ["globe", "Globe", "Media", Globe, "world earth"],
  ["briefcase", "Briefcase", "Career", Briefcase, "work job experience cv"],
  ["education", "Graduation cap", "Career", GraduationCap, "education school degree cv"],
  ["award", "Award", "Career", Award, "certificate medal cv"],
  ["trophy", "Trophy", "Career", Trophy, "achievement win cv"],
  ["languages", "Languages", "Career", Languages, "speak translate cv"],
  ["link", "Link", "Career", Link, "website portfolio url cv"],
  ["company", "Company", "Career", Building2, "office building employer cv"],
  ["code", "Code", "Career", CodeXml, "developer software skills cv"],
  ["book", "Book", "Career", BookOpen, "courses publications reading cv"],
  ["target", "Target", "Career", Target, "goal objective cv"],
  ["idea", "Idea", "Career", Lightbulb, "projects creative cv"],
  ["handshake", "Handshake", "Career", Handshake, "volunteer partner references cv"],
];
export const iconLibrary = entries.map(([id, name, category, icon, tags]) => ({ id, name, category, icon, tags }));

export async function makeIcon(id: string) {
  const entry = iconLibrary.find((icon) => icon.id === id);
  if (!entry) throw new Error("Unknown icon");
  const svg = renderToStaticMarkup(createElement(entry.icon, { size: 96, color: "#294836", strokeWidth: 1.5 }));
  const parsed = await loadSVGFromString(svg);
  const object = named(new Group(parsed.objects.filter((o) => !!o)), `${entry.name} icon`);
  Object.assign(object, { iconName: id });
  object.set({ left: 180, top: 240, fill: "#294836" });
  return object;
}
