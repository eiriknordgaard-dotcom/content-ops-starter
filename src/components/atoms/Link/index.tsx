import * as React from 'react';
import NextLink from 'next/link';

export default function Link({ children, href, ...other }) {
    // Pass Any internal link to Next.js Link, for anything else, use <a> tag
    const internal = /^\/(?!\/)/.test(href);
    const externalHttp = /^https?:\/\//i.test(href);
    if (internal && !/^\/(?:[?#]|$)/.test(href)) {
        return (
            <NextLink href={href} {...other}>
                {children}
            </NextLink>
        );
    }

    return (
        <a href={href} {...(externalHttp ? { target: '_blank', rel: 'noopener noreferrer' } : {})} {...other}>
            {children}
        </a>
    );
}
