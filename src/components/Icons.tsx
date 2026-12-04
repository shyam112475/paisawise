import React from 'react';
import {
  ArrowLeftRight,
  Banknote,
  Briefcase,
  Car,
  CreditCard,
  Film,
  Gift,
  Globe,
  HeartPulse,
  HelpCircle,
  Home,
  Landmark,
  Receipt,
  RotateCcw,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Sparkles,
  Tag,
  Utensils,
  Wallet,
} from 'lucide-react';
import type { AccountKind, CategoryIconKey } from '../types';

export const CategoryIcon: React.FC<{ icon: CategoryIconKey; className?: string }> = ({
  icon,
  className = 'w-5 h-5',
}) => {
  switch (icon) {
    case 'utensils':
      return <Utensils className={className} />;
    case 'car':
      return <Car className={className} />;
    case 'receipt':
      return <Receipt className={className} />;
    case 'shopping-bag':
      return <ShoppingBag className={className} />;
    case 'smartphone':
      return <Smartphone className={className} />;
    case 'heart-pulse':
      return <HeartPulse className={className} />;
    case 'home':
      return <Home className={className} />;
    case 'film':
      return <Film className={className} />;
    case 'shopping-cart':
      return <ShoppingCart className={className} />;
    case 'briefcase':
      return <Briefcase className={className} />;
    case 'gift':
      return <Gift className={className} />;
    case 'rotate-ccw':
      return <RotateCcw className={className} />;
    case 'sparkles':
      return <Sparkles className={className} />;
    case 'globe':
      return <Globe className={className} />;
    case 'help-circle':
      return <HelpCircle className={className} />;
    case 'tag':
    default:
      return <Tag className={className} />;
  }
};

export const AccountIcon: React.FC<{ kind: AccountKind; className?: string }> = ({
  kind,
  className = 'w-5 h-5',
}) => {
  switch (kind) {
    case 'wallet':
      return <Wallet className={className} />;
    case 'bank':
      return <Landmark className={className} />;
    case 'cash':
      return <Banknote className={className} />;
    case 'other':
    default:
      return <CreditCard className={className} />;
  }
};

export const TransferIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <ArrowLeftRight className={className} />
);
