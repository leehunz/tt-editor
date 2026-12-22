import type { MDXComponents } from 'mdx/types';
import type { ComponentPropsWithoutRef } from 'react';

const components: MDXComponents = {
  // 좁은 화면에서 표만 가로로 스크롤되게 한다.
  table: (props: ComponentPropsWithoutRef<'table'>) => (
    <div className="table" tabIndex={0}>
      <table {...props} />
    </div>
  ),
};

export const useMDXComponents = () => components;
