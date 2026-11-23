import { forwardRef } from 'react';

/**
 * Button - Design System Primitive
 * Variants: primary | secondary | ghost | danger
 * Sizes: sm (34px) | md (42px)
 */
export const Button = forwardRef(function Button(
  {
    children,
    variant = 'secondary',
    size = 'md',
    icon,
    iconRight,
    loading = false,
    disabled = false,
    className = '',
    style = {},
    type = 'button',
    ariaLabel,
    ...props
  },
  ref
) {
  const isIconOnly = Boolean(icon && !children);

  const buttonVariant = ['primary', 'secondary', 'ghost', 'danger'].includes(variant) ? variant : 'secondary';

  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      aria-label={ariaLabel || (typeof children === 'string' ? children : undefined)}
      className={`btn btn-${buttonVariant} ${size === 'sm' ? 'btn-sm' : ''} ui-button ui-button-${variant} ui-button-${size} ${isIconOnly ? 'ui-button-icon-only' : ''} ${className}`}
      style={style}
      {...props}
    >
      {loading ? (
        <span
          style={{
            width: size === 'sm' ? 12 : 14,
            height: size === 'sm' ? 12 : 14,
            borderRadius: '50%',
            border: '2px solid currentColor',
            borderTopColor: 'transparent',
            animation: 'ui-spin 0.6s linear infinite',
            display: 'inline-block',
          }}
        />
      ) : (
        icon && <span style={{ display: 'inline-flex', alignItems: 'center' }}>{icon}</span>
      )}
      {children}
      {!loading && iconRight && (
        <span style={{ display: 'inline-flex', alignItems: 'center' }}>{iconRight}</span>
      )}
    </button>
  );
});

export default Button;
